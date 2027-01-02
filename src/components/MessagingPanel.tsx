import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Ban, Bell, BellOff, BookOpen, ChevronRight, Flag, ImagePlus, Info, LoaderCircle, LogOut,
  MessageCircle, MoreVertical, RefreshCw, Send, UserRound, UsersRound, WifiOff, X,
} from 'lucide-react';
import { fetchCommunities, fetchMyMemberships, productAction, type Community, type CommunityMembership } from '../services/productApi';
import { messagingAction, uploadAppPhoto, MessagingError, type ChatMessage, type ChatThread, type InboxResult } from '../services/messagingApi';
import { cacheGet, cacheSet, cacheDelete, cacheDeleteScope, cacheList, getSyncMeta, patchSyncMeta, mergeNewestFirst, mergeThreads, MESSAGE_CACHE_LIMIT } from '../lib/offlineCache';
import { submitReport, type ReportReasonCode } from '../services/reportApi';
import PrivatePhoto from './PrivatePhoto';
import UserSearch from './UserSearch';
import { feedback } from '../lib/feedback';
import { clockTime, dayDividerLabel, dayKey, relativeTime } from '../lib/relativeTime';
import '../styles/messaging.css';

type GroupChat = Community & { writable: boolean };
type Target = {
  threadId?: string;
  communityId?: string;
  kind: 'private' | 'group';
  title: string;
  writable: boolean;
  peerId?: string;
  avatarUrl?: string | null;
  category?: string;
  rules?: string;
  description?: string;
};
type Outgoing = { clientId: string; body: string; mediaId: string | null; failed: boolean; createdAt: string };
type DialogState =
  | { kind: 'confirm'; action: 'block' | 'close' | 'leave'; title: string; message: string; confirmLabel: string }
  | { kind: 'report'; mode: 'chat' | 'community'; title: string; targetId: string }
  | { kind: 'rules'; title: string; rules: string }
  | { kind: 'info'; title: string; heading: string; message: string };

const reportReasons: { value: ReportReasonCode; label: string }[] = [
  { value: 'privacy', label: 'Privacy concern' },
  { value: 'misleading_terms', label: 'Misleading information' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'safety', label: 'Safety concern' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Other' },
];

function looksLikeRawId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(value) || /^member\s+[0-9a-f]/i.test(value);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'P';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function threadName(thread: ChatThread) {
  const name = typeof thread.display_name === 'string' ? thread.display_name.trim() : '';
  if (!name || looksLikeRawId(name)) return 'Project Goke member';
  return name;
}

function threadPreview(thread: ChatThread) {
  if (thread.status === 'requested') return 'Chat request';
  if (thread.status === 'declined') return 'Request declined';
  if (thread.status === 'closed') return 'Conversation closed';
  const last = typeof thread.last_message === 'string' ? thread.last_message.trim() : '';
  return last || 'No messages yet. Say hi.';
}

function messageAuthor(message: ChatMessage, isSelf: boolean) {
  if (isSelf || message.author_name === 'You') return 'You';
  const name = typeof message.author_name === 'string' ? message.author_name.trim() : '';
  if (!name || name === 'Member' || looksLikeRawId(name)) return 'Project Goke member';
  return name;
}

function Avatar({ name, url, className = '' }: { name: string; url?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  return <span className={`mp-avatar ${className}`} aria-hidden="true">{url && !failed ? <img src={url} alt="" onError={() => setFailed(true)}/> : initials(name)}</span>;
}

function GroupAvatar({ className = '' }: { className?: string }) {
  return <div className={`mp-avatar mp-group-avatar ${className}`} aria-hidden="true"><UsersRound size={18}/></div>;
}

const MESSAGE_PAGE_SIZE = 30;
const RESUME_SYNC_THROTTLE_MS = 20000;

function cacheTargetKey(t: { threadId?: string; communityId?: string }) {
  return t.threadId ? `thread:${t.threadId}` : `group:${t.communityId ?? ''}`;
}

function threadPeerId(thread: ChatThread, userId: string) {
  return thread.peer_id ?? (thread.requester_id === userId ? thread.recipient_id : thread.requester_id);
}

function buildGroups(communityRows: Community[], membershipRows: CommunityMembership[]): GroupChat[] {
  return communityRows
    .filter(c => membershipRows.some(m => m.community_id === c.id && ['active', 'muted'].includes(m.status)))
    .map(c => ({ ...c, writable: membershipRows.find(m => m.community_id === c.id)?.status === 'active' }));
}

async function removeThreadCaches(userId: string, threadId: string) {
  await Promise.all([
    cacheDelete(userId, 'threads', threadId),
    cacheDelete(userId, 'messages', `thread:${threadId}`),
    cacheDelete(userId, 'sync', `thread:${threadId}`),
  ]);
}

async function pruneBlockedThreadCaches(userId: string, blocked: Set<string>) {
  if (!blocked.size) return [] as ChatThread[];
  const cached = await cacheList<ChatThread>(userId, 'threads');
  const removed: ChatThread[] = [];
  for (const item of cached) {
    const thread = item.value;
    if (thread?.id && blocked.has(threadPeerId(thread, userId))) {
      removed.push(thread);
      await removeThreadCaches(userId, thread.id);
    }
  }
  return removed;
}

export default function MessagingPanel({ user, onAccount, onOpenProfile, onOpenCommunity }: {
  user: User | null;
  onAccount: () => void;
  onOpenProfile?: (userId: string) => void;
  onOpenCommunity?: (communityId: string) => void;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [groups, setGroups] = useState<GroupChat[]>([]);
  const [target, setTarget] = useState<Target | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const [mediaId, setMediaId] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoPreview, setPhotoPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorRetry, setErrorRetry] = useState<'inbox' | 'thread' | null>(null);
  const [note, setNote] = useState('');
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderAvailable, setOlderAvailable] = useState(false);
  const [inboxOlder, setInboxOlder] = useState(false);
  const [inboxReady, setInboxReady] = useState(false);
  const [groupsReady, setGroupsReady] = useState(false);
  const [conversationReady, setConversationReady] = useState(false);
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [reportReason, setReportReason] = useState<ReportReasonCode>('other');
  const [reportDetails, setReportDetails] = useState('');
  const [mutedIds, setMutedIds] = useState<Set<string>>(new Set());
  const [readMarkers, setReadMarkers] = useState<Record<string, number>>({});
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [tab, setTab] = useState<'chats' | 'groups' | 'people'>('chats');

  const inboxRequest = useRef(0);
  const lock = useRef(false);
  const draft = useRef<{ key: string; fingerprint: string } | null>(null);
  const backoff = useRef(0);
  const requestId = useRef(0);
  const threadsRef = useRef<ChatThread[]>([]);
  const groupsRef = useRef<GroupChat[]>([]);
  const targetRef = useRef<Target | null>(null);
  const threadCache = useRef<ChatMessage[]>([]);
  const displayLimitRef = useRef(MESSAGE_PAGE_SIZE);
  const olderAvailableRef = useRef(false);
  const lastResumeSync = useRef(0);
  const syncActionsRef = useRef<{ inbox: () => void; thread: () => void }>({ inbox: () => {}, thread: () => {} });
  const menuRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const photoPreviewRef = useRef('');

  const readStorageKey = user ? `signal:chat-read:${user.id}` : '';
  const targetKey = target ? (target.threadId ?? target.communityId ?? '') : '';
  const isMuted = Boolean(targetKey && mutedIds.has(targetKey));

  const clearPhotoSelection = () => {
    if (photoPreviewRef.current) { URL.revokeObjectURL(photoPreviewRef.current); photoPreviewRef.current = ''; }
    setPhotoPreview('');
    setMediaId('');
  };

  const refreshInbox = async (cursor?: ChatThread, options: { forceFull?: boolean; background?: boolean } = {}) => {
    const uid = user?.id;
    if (!uid) return;
    const sequence = ++inboxRequest.current;
    const hasExisting = threadsRef.current.length > 0 || groupsRef.current.length > 0;
    if (!options.background || !hasExisting) setLoading(true);
    setError(''); setErrorRetry(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (sequence === inboxRequest.current) setLoading(false);
      if (!threadsRef.current.length && !groupsRef.current.length) {
        setError("You're offline. Connect to load your conversations.");
        setErrorRetry('inbox');
      }
      return;
    }
    const inboxMeta = !cursor ? await getSyncMeta(uid, 'inbox') : null;
    if (sequence !== inboxRequest.current) return;
    const useDelta = Boolean(!cursor && !options.forceFull && inboxMeta?.last_synced_at && threadsRef.current.length > 0);
    const inboxPayload: Record<string, unknown> = cursor
      ? { action: 'inbox', before: cursor.updated_at, beforeId: cursor.id }
      : useDelta
        ? { action: 'inbox', updatedAfter: inboxMeta!.last_synced_at }
        : { action: 'inbox' };
    const results = await Promise.allSettled([
      messagingAction<InboxResult>(inboxPayload),
      fetchCommunities(),
      fetchMyMemberships(),
    ]);
    if (sequence !== inboxRequest.current) return;
    const [inbox, communities, members] = results;
    if (useDelta && inbox.status === 'fulfilled' && Array.isArray(inbox.value?.threads) && Array.isArray(inbox.value?.blockedPeerIds) && inboxMeta) {
      const previousBlocked = new Set(Array.isArray(inboxMeta.blocked_peer_ids) ? inboxMeta.blocked_peer_ids : []);
      const nextBlocked = new Set(inbox.value.blockedPeerIds.filter((id): id is string => typeof id === 'string'));
      if (Array.from(previousBlocked).some(id => !nextBlocked.has(id))) {
        void refreshInbox(undefined, { ...options, forceFull: true });
        return;
      }
    }
    const failures: string[] = [];
    if (inbox.status === 'fulfilled' && Array.isArray(inbox.value?.threads)) {
      const result = inbox.value;
      const syncedAt = typeof result.syncedAt === 'string' && result.syncedAt ? result.syncedAt : new Date().toISOString();
      const responseBlocked = Array.isArray(result.blockedPeerIds) ? result.blockedPeerIds.filter((id): id is string => typeof id === 'string') : [];
      const blocked = new Set(responseBlocked);
      const incoming = result.threads.filter((thread): thread is ChatThread => Boolean(thread?.id));
      let nextThreads: ChatThread[];
      if (cursor) {
        nextThreads = incoming.filter(thread => !blocked.has(threadPeerId(thread, uid)));
        await Promise.all(nextThreads.map(thread => cacheSet(uid, 'threads', thread.id, thread)));
      } else if (useDelta) {
        const blockedCached = await pruneBlockedThreadCaches(uid, blocked);
        const base = threadsRef.current.filter(thread => !blocked.has(threadPeerId(thread, uid)));
        nextThreads = mergeThreads(base, incoming.filter(thread => !blocked.has(threadPeerId(thread, uid))));
        await Promise.all(nextThreads.filter(thread => incoming.some(item => item.id === thread.id)).map(thread => cacheSet(uid, 'threads', thread.id, thread)));
        if (blockedCached.length) {
          const active = targetRef.current;
          if (active?.kind === 'private' && active.peerId && blocked.has(active.peerId)) {
            requestId.current++;
            targetRef.current = null; setTarget(null); setOutgoing(null); setMessages([]); threadCache.current = []; setConversationReady(false); setOlderAvailable(false); setNote('This conversation is no longer available.');
          } else {
            nextThreads = nextThreads.filter(thread => !blockedCached.some(removed => removed.id === thread.id));
          }
        }
      } else {
        await pruneBlockedThreadCaches(uid, blocked);
        nextThreads = incoming.filter(thread => !blocked.has(threadPeerId(thread, uid)));
        await cacheDeleteScope(uid, 'threads');
        await Promise.all(nextThreads.map(thread => cacheSet(uid, 'threads', thread.id, thread)));
      }
      threadsRef.current = nextThreads;
      setThreads(nextThreads);
      setInboxOlder(Boolean(cursor));
      setInboxReady(true);
      if (!cursor) await patchSyncMeta(uid, 'inbox', { last_synced_at: syncedAt, blocked_peer_ids: responseBlocked });
    } else {
      setInboxReady(false);
      failures.push('Private chats could not be loaded. Please refresh conversations.');
    }
    if (communities.status === 'fulfilled' && members.status === 'fulfilled') {
      const communityRows = Array.isArray(communities.value) ? communities.value : [];
      const membershipRows = Array.isArray(members.value) ? members.value : [];
      const previousGroups = groupsRef.current;
      const nextGroups = buildGroups(communityRows, membershipRows);
      const nextIds = new Set(nextGroups.map(group => group.id));
      const removed = previousGroups.filter(group => !nextIds.has(group.id));
      groupsRef.current = nextGroups;
      setGroups(nextGroups);
      setGroupsReady(true);
      await Promise.all([
        cacheSet(uid, 'communities', 'directory', communityRows),
        cacheSet(uid, 'memberships', 'me', membershipRows),
        ...removed.flatMap(group => [
          cacheDelete(uid, 'messages', `group:${group.id}`),
          cacheDelete(uid, 'sync', `group:${group.id}`),
        ]),
      ]);
      if (removed.length) {
        const active = targetRef.current;
        if (active?.kind === 'group' && active.communityId && removed.some(group => group.id === active.communityId)) {
          requestId.current++;
          targetRef.current = null; setTarget(null); setOutgoing(null); setMessages([]); threadCache.current = []; setConversationReady(false); setOlderAvailable(false); setNote('This group is no longer available.');
        }
      }
    } else {
      setGroupsReady(false);
      failures.push('Association chats could not be loaded. Please refresh conversations.');
    }
    if (sequence !== inboxRequest.current) return;
    if (failures.length) {
      setError(failures.join(' '));
      setErrorRetry('inbox');
    }
    setLoading(false);
  };

  const fetchTargetMessages = async (t: Target, identity: number) => {
    const uid = user?.id;
    if (!uid) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const key = cacheTargetKey(t);
    const newest = threadCache.current[0];
    const hasCursor = Boolean(newest?.created_at && newest?.id);
    try {
      const items = await messagingAction<ChatMessage[]>({
        action: 'messages', threadId: t.threadId, communityId: t.communityId,
        ...(hasCursor && newest ? { after: newest.created_at, afterId: newest.id } : {}),
      });
      if (identity !== requestId.current) return;
      if (!Array.isArray(items)) throw new Error('Messages could not be loaded. Please try again.');
      const merged = mergeNewestFirst(threadCache.current, items, MESSAGE_CACHE_LIMIT);
      threadCache.current = merged;
      displayLimitRef.current = Math.max(MESSAGE_PAGE_SIZE, displayLimitRef.current);
      setMessages(merged.slice(0, displayLimitRef.current));
      if (!hasCursor) {
        const older = items.length >= MESSAGE_PAGE_SIZE;
        setOlderAvailable(older); olderAvailableRef.current = older;
      }
      setConversationReady(true); setError(''); setErrorRetry(null); backoff.current = 0;
      await cacheSet(uid, 'messages', key, merged);
      const latest = merged[0];
      await patchSyncMeta(uid, key, {
        last_synced_at: new Date().toISOString(),
        last_message_id: latest?.id ?? null,
        last_message_at: latest?.created_at ?? null,
      });
    } catch (e) {
      if (identity !== requestId.current) return;
      const message = e instanceof Error ? e.message : 'Conversation unavailable.';
      const hasContent = threadCache.current.length > 0;
      if (hasContent && message === 'This action is unavailable right now. Please try again.') {
        await cacheDelete(uid, 'messages', key);
        await cacheDelete(uid, 'sync', key);
        if (identity !== requestId.current) return;
        threadCache.current = [];
        displayLimitRef.current = MESSAGE_PAGE_SIZE;
        setMessages([]); setOlderAvailable(false); olderAvailableRef.current = false; setConversationReady(false);
      }
      setError(message); setErrorRetry('thread');
      backoff.current = Date.now() + Math.max(60000, e instanceof MessagingError ? e.retryAfter * 1000 : 60000);
    }
  };

  const hydrateAndSyncTarget = async (t: Target, identity: number) => {
    const uid = user?.id;
    if (!uid) return;
    const key = cacheTargetKey(t);
    const cached = await cacheGet<ChatMessage[]>(uid, 'messages', key);
    if (identity !== requestId.current) return;
    const cachedList = Array.isArray(cached) ? mergeNewestFirst(cached, [], MESSAGE_CACHE_LIMIT) : [];
    if (cachedList.length) {
      threadCache.current = cachedList;
      displayLimitRef.current = MESSAGE_PAGE_SIZE;
      setMessages(cachedList.slice(0, MESSAGE_PAGE_SIZE));
      setConversationReady(true);
      const older = cachedList.length >= MESSAGE_PAGE_SIZE;
      setOlderAvailable(older); olderAvailableRef.current = older;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!cachedList.length) {
        setConversationReady(false);
        setError("You're offline. Connect to load this conversation.");
        setErrorRetry('thread');
      }
      return;
    }
    await fetchTargetMessages(t, identity);
  };

  const refreshActiveThread = async () => {
    const t = targetRef.current;
    if (!t || !user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    await fetchTargetMessages(t, requestId.current);
  };

  const loadOlderMessages = async () => {
    const t = targetRef.current;
    const uid = user?.id;
    if (!t || !uid || olderBusy) return;
    if (threadCache.current.length > messages.length) {
      const nextLimit = Math.min(threadCache.current.length, displayLimitRef.current + MESSAGE_PAGE_SIZE);
      displayLimitRef.current = nextLimit;
      setMessages(threadCache.current.slice(0, nextLimit));
      return;
    }
    if (!olderAvailableRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setNote("You're offline. Older messages will load when you reconnect.");
      return;
    }
    const oldest = messages.at(-1);
    if (!oldest) return;
    const identity = requestId.current;
    setOlderBusy(true);
    try {
      const items = await messagingAction<ChatMessage[]>({
        action: 'messages', threadId: t.threadId, communityId: t.communityId,
        before: oldest.created_at, beforeId: oldest.id,
      });
      if (identity !== requestId.current) return;
      if (!Array.isArray(items)) throw new Error('Messages could not be loaded. Please try again.');
      const merged = mergeNewestFirst(threadCache.current, items, MESSAGE_CACHE_LIMIT);
      threadCache.current = merged;
      const nextLimit = Math.min(merged.length, Math.max(displayLimitRef.current, messages.length) + MESSAGE_PAGE_SIZE);
      displayLimitRef.current = nextLimit;
      setMessages(merged.slice(0, nextLimit));
      const more = items.length >= MESSAGE_PAGE_SIZE;
      setOlderAvailable(more); olderAvailableRef.current = more;
      await cacheSet(uid, 'messages', cacheTargetKey(t), merged);
      const newest = merged[0];
      if (newest) await patchSyncMeta(uid, cacheTargetKey(t), { last_message_id: newest.id, last_message_at: newest.created_at });
      setError(''); setErrorRetry(null);
    } catch (e) {
      if (identity !== requestId.current) return;
      setError(e instanceof Error ? e.message : 'Older messages could not be loaded.');
      setErrorRetry('thread');
    } finally {
      if (identity === requestId.current) setOlderBusy(false);
    }
  };

  const clearActiveThread = () => {
    requestId.current++;
    targetRef.current = null;
    setTarget(null);
    setOutgoing(null);
    clearPhotoSelection();
    setPhotoBusy(false);
    setMessages([]);
    threadCache.current = [];
    setConversationReady(false);
    setOlderAvailable(false); olderAvailableRef.current = false;
    setOlderBusy(false);
    displayLimitRef.current = MESSAGE_PAGE_SIZE;
  };

  const markThreadRead = (thread: ChatThread) => {
    if (!readStorageKey) return;
    const stamp = Math.max(Date.now(), Date.parse(thread.last_message_at ?? thread.updated_at ?? '') || 0);
    setReadMarkers(current => {
      const next = { ...current, [thread.id]: stamp };
      try { localStorage.setItem(readStorageKey, JSON.stringify(next)); } catch { /* Read markers are a local convenience. */ }
      return next;
    });
  };

  const unreadFor = (thread: ChatThread) => {
    const count = Number.isFinite(thread.unread_count) ? Math.max(0, Number(thread.unread_count)) : 0;
    if (!count) return 0;
    const lastAt = Date.parse(thread.last_message_at ?? thread.updated_at ?? '');
    const marker = readMarkers[thread.id];
    if (typeof marker === 'number' && Number.isFinite(lastAt) && marker >= lastAt) return 0;
    return count;
  };

  const open = (next: Target) => {
    const identity = ++requestId.current;
    targetRef.current = next;
    threadCache.current = [];
    displayLimitRef.current = MESSAGE_PAGE_SIZE;
    olderAvailableRef.current = false;
    setTarget(next); setMessages([]); setConversationReady(false);
    setOlderAvailable(false); setOlderBusy(false);
    setBody(''); clearPhotoSelection(); setError(''); setErrorRetry(null); setNote('');
    setPhotoBusy(false);
    setOutgoing(null); setMenuOpen(false); setDialog(null); setDialogError('');
    draft.current = null;
    void hydrateAndSyncTarget(next, identity);
  };

  const openThread = (thread: ChatThread) => {
    if (!user) return;
    const name = threadName(thread);
    const peerId = thread.peer_id ?? (thread.requester_id === user.id ? thread.recipient_id : thread.requester_id);
    markThreadRead(thread);
    open({ threadId: thread.id, kind: 'private', title: name, writable: true, peerId, avatarUrl: thread.avatar_url ?? null });
  };

  const run = async (payload: Record<string, unknown>, success: string): Promise<boolean> => {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError(''); setErrorRetry(null);
    try {
      await messagingAction(payload);
      setNote(success);
      await refreshInbox(undefined, { forceFull: true });
      feedback('success');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action unavailable.');
      setErrorRetry(null);
      return false;
    } finally {
      lock.current = false; setBusy(false);
    }
  };

  const respondToRequest = async (thread: ChatThread, decision: 'accepted' | 'declined') => {
    await run({ action: 'respond_chat', threadId: thread.id, decision }, decision === 'accepted' ? 'Request accepted.' : 'Request declined.');
  };

  const deliver = async (t: Target, content: { body: string; mediaId: string | null; clientId: string }) => {
    const destination = t.threadId ? { threadId: t.threadId } : { communityId: t.communityId };
    const optimistic: Outgoing = { clientId: content.clientId, body: content.body, mediaId: content.mediaId, failed: false, createdAt: new Date().toISOString() };
    setOutgoing(optimistic);
    setError(''); setErrorRetry(null); setNote('');
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOutgoing({ ...optimistic, failed: true });
      setError("You're offline. Your message is saved here and can be sent when you reconnect.");
      setErrorRetry(null);
      return;
    }
    try {
      await messagingAction({ action: 'send', ...destination, body: content.body, mediaId: content.mediaId, clientId: content.clientId });
    } catch (e) {
      setOutgoing(current => current && current.clientId === content.clientId
        ? { ...current, failed: true }
        : { clientId: content.clientId, body: content.body, mediaId: content.mediaId, failed: true, createdAt: new Date().toISOString() });
      setError(e instanceof Error ? e.message : 'Message could not be sent.');
      setErrorRetry(null);
      return;
    }
    setOutgoing(null);
    setBody(''); clearPhotoSelection(); draft.current = null;
    feedback('success');
    const active = targetRef.current;
    if (active && active.threadId === t.threadId && active.communityId === t.communityId) {
      await fetchTargetMessages(t, requestId.current);
    }
  };

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (lock.current || !target || (!body.trim() && !mediaId)) return;
    lock.current = true; setBusy(true);
    const trimmed = body.trim();
    const contentMedia = mediaId || null;
    const destination = target.threadId ? { threadId: target.threadId } : { communityId: target.communityId };
    const fingerprint = JSON.stringify({ ...destination, body: trimmed, mediaId: contentMedia });
    if (draft.current?.fingerprint !== fingerprint) draft.current = { key: crypto.randomUUID(), fingerprint };
    const content = { body: trimmed, mediaId: contentMedia, clientId: draft.current.key };
    await deliver(target, content);
    lock.current = false; setBusy(false);
  };

  const retryOutgoing = async () => {
    if (lock.current || !target || !outgoing || !outgoing.failed) return;
    lock.current = true; setBusy(true);
    const destination = target.threadId ? { threadId: target.threadId } : { communityId: target.communityId };
    const fingerprint = JSON.stringify({ ...destination, body: outgoing.body, mediaId: outgoing.mediaId });
    draft.current = { key: outgoing.clientId, fingerprint };
    setBody(outgoing.body); setMediaId(outgoing.mediaId ?? '');
    await deliver(target, { body: outgoing.body, mediaId: outgoing.mediaId, clientId: outgoing.clientId });
    lock.current = false; setBusy(false);
  };

  const photo = async (file?: File) => {
    if (!file || !target || lock.current) return;
    lock.current = true; setBusy(true); setPhotoBusy(true); setError(''); setErrorRetry(null); setNote('');
    if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
    const preview = URL.createObjectURL(file);
    photoPreviewRef.current = preview; setPhotoPreview(preview);
    try {
      const destination = target.threadId ? { threadId: target.threadId } : { communityId: target.communityId };
      setMediaId(await uploadAppPhoto(file, { purpose: 'chat', ...destination }));
      setNote('Photo ready. Send it with your message.');
    } catch (e) {
      clearPhotoSelection();
      setNote('');
      setError(e instanceof Error ? e.message : 'Photo upload failed.');
      setErrorRetry(null);
    } finally {
      setPhotoBusy(false);
      lock.current = false; setBusy(false);
    }
  };

  const hideMessage = async (message: ChatMessage, t: Target) => {
    if (lock.current) return;
    if (!window.confirm('Hide this message?')) return;
    const identity = requestId.current;
    const ok = await run({ action: 'hide_message', id: message.id }, 'Message hidden.');
    if (!ok || identity !== requestId.current || !user) return;
    const key = cacheTargetKey(t);
    const next = threadCache.current.filter(item => item.id !== message.id);
    threadCache.current = next;
    setMessages(next.slice(0, Math.max(displayLimitRef.current, MESSAGE_PAGE_SIZE)));
    await cacheSet(user.id, 'messages', key, next);
    const latest = next[0];
    await patchSyncMeta(user.id, key, {
      last_synced_at: new Date().toISOString(),
      last_message_id: latest?.id ?? null,
      last_message_at: latest?.created_at ?? null,
    });
    if (navigator.onLine) void fetchTargetMessages(t, identity);
  };

  const toggleMute = () => {
    if (!targetKey) return;
    setMutedIds(current => {
      const next = new Set(current);
      if (next.has(targetKey)) next.delete(targetKey); else next.add(targetKey);
      try { localStorage.setItem('signal:chat-muted', JSON.stringify(Array.from(next))); } catch { /* Mute is a local preference. */ }
      return next;
    });
    setNote(isMuted ? 'Chat unmuted.' : 'Chat muted.');
    setMenuOpen(false);
    feedback('selection');
  };

  const openDialog = (next: DialogState) => {
    setMenuOpen(false); setDialog(next); setDialogError(''); setReportReason('other'); setReportDetails(''); setDialogBusy(false);
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null); setDialogError(''); setDialogBusy(false);
  };

  const confirmDialog = async () => {
    if (!dialog || dialog.kind !== 'confirm' || dialogBusy || !target) return;
    setDialogBusy(true); setDialogError('');
    const uid = user?.id;
    try {
      if (dialog.action === 'block') {
        if (!target.peerId) throw new Error('Member unavailable.');
        await productAction({ action: 'block_user', userId: target.peerId });
        if (uid) {
          if (target.threadId) await removeThreadCaches(uid, target.threadId);
          await pruneBlockedThreadCaches(uid, new Set([target.peerId]));
        }
        setDialog(null); clearActiveThread(); setNote('Member blocked.');
        await refreshInbox(undefined, { forceFull: true }); feedback('success');
      } else if (dialog.action === 'close') {
        if (!target.threadId) throw new Error('Conversation unavailable.');
        await messagingAction({ action: 'respond_chat', threadId: target.threadId, decision: 'closed' });
        if (uid) await removeThreadCaches(uid, target.threadId);
        setDialog(null); clearActiveThread(); setNote('Conversation closed.');
        await refreshInbox(undefined, { forceFull: true }); feedback('success');
      } else {
        if (!target.communityId) throw new Error('Group unavailable.');
        await productAction({ action: 'leave_community', communityId: target.communityId });
        if (uid) {
          await cacheDelete(uid, 'messages', `group:${target.communityId}`);
          await cacheDelete(uid, 'sync', `group:${target.communityId}`);
        }
        setDialog(null); clearActiveThread(); setNote('You left the group.');
        await refreshInbox(undefined, { forceFull: true }); feedback('success');
      }
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : 'This action could not be completed. Please try again.');
    } finally {
      setDialogBusy(false);
    }
  };

  const submitReportDialog = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dialog || dialog.kind !== 'report' || dialogBusy) return;
    setDialogBusy(true); setDialogError('');
    try {
      if (dialog.mode === 'chat') {
        await messagingAction({ action: 'report_chat', threadId: dialog.targetId, reason: reportReason, details: reportDetails.trim() });
      } else {
        await submitReport({ targetType: 'community', targetId: dialog.targetId, reasonCode: reportReason, details: reportDetails.trim() || undefined });
      }
      setDialog(null);
      setNote('Thanks. Your report has been sent to the review team.');
      feedback('success');
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "We couldn't send your report. Please try again.");
    } finally {
      setDialogBusy(false);
    }
  };

  const openProfile = () => {
    setMenuOpen(false);
    if (target?.peerId) onOpenProfile?.(target.peerId);
  };

  const openGroupInfo = () => {
    setMenuOpen(false);
    if (!target) return;
    if (onOpenCommunity && target.communityId) onOpenCommunity(target.communityId);
    else openDialog({ kind: 'info', title: 'Group info', heading: target.title, message: [target.category, target.description].filter(Boolean).join(' · ') || 'Group details are not available right now.' });
  };

  const leaveGroupDialog = () => {
    if (!target) return;
    openDialog({
      kind: 'confirm', action: 'leave', title: `Leave ${target.title}?`,
      message: 'You will stop seeing new messages and posts from this group.', confirmLabel: 'Leave group',
    });
  };

  const openReportDialog = (mode: 'chat' | 'community') => {
    if (!target) return;
    if (mode === 'chat') openDialog({ kind: 'report', mode: 'chat', title: 'Report conversation', targetId: target.threadId ?? '' });
    else openDialog({ kind: 'report', mode: 'community', title: 'Report group', targetId: target.communityId ?? '' });
  };

  useEffect(() => {
    const update = () => setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  useEffect(() => {
    if (!readStorageKey) { setReadMarkers({}); return; }
    try {
      const parsed = JSON.parse(localStorage.getItem(readStorageKey) ?? '{}');
      setReadMarkers(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {});
    } catch { setReadMarkers({}); }
  }, [readStorageKey]);

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('signal:chat-muted') ?? '[]');
      setMutedIds(new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : []));
    } catch { setMutedIds(new Set()); }
  }, [user?.id]);

  syncActionsRef.current = {
    inbox: () => { void refreshInbox(undefined, { background: true }); },
    thread: () => {
      const active = targetRef.current;
      if (active) void fetchTargetMessages(active, requestId.current);
    },
  };

  useEffect(() => {
    const uid = user?.id;
    if (!uid) {
      inboxRequest.current++;
      setThreads([]); threadsRef.current = [];
      setGroups([]); groupsRef.current = [];
      setInboxReady(false); setGroupsReady(false); setInboxOlder(false); setLoading(false);
      return;
    }
    const sequence = ++inboxRequest.current;
    lastResumeSync.current = 0;
    setThreads([]); threadsRef.current = [];
    setGroups([]); groupsRef.current = [];
    setInboxReady(false); setGroupsReady(false); setInboxOlder(false);
    setTarget(null); targetRef.current = null; setMessages([]); threadCache.current = [];
    setConversationReady(false); setOlderAvailable(false); olderAvailableRef.current = false;
    displayLimitRef.current = MESSAGE_PAGE_SIZE;
    setLoading(true); setError(''); setErrorRetry(null);
    let cancelled = false;
    (async () => {
      const [threadItems, cachedCommunities, cachedMemberships] = await Promise.all([
        cacheList<ChatThread>(uid, 'threads'),
        cacheGet<Community[]>(uid, 'communities', 'directory'),
        cacheGet<CommunityMembership[]>(uid, 'memberships', 'me'),
      ]);
      if (cancelled || sequence !== inboxRequest.current) return;
      const cachedThreads = threadItems.map(item => item.value).filter((thread): thread is ChatThread => Boolean(thread?.id));
      if (cachedThreads.length) {
        const sorted = mergeThreads(cachedThreads, []);
        threadsRef.current = sorted; setThreads(sorted); setInboxReady(true);
      }
      if (Array.isArray(cachedCommunities) && Array.isArray(cachedMemberships)) {
        const cachedGroups = buildGroups(cachedCommunities, cachedMemberships);
        groupsRef.current = cachedGroups; setGroups(cachedGroups); setGroupsReady(true);
      }
      const hasCache = cachedThreads.length > 0 || Array.isArray(cachedCommunities);
      if (hasCache) setLoading(false);
      void refreshInbox(undefined, { background: hasCache });
    })();
    return () => { cancelled = true; inboxRequest.current++; requestId.current++; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const resume = () => {
      if (document.hidden || typeof navigator === 'undefined' || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastResumeSync.current < RESUME_SYNC_THROTTLE_MS) return;
      if (now < backoff.current) return;
      lastResumeSync.current = now;
      if (targetRef.current) syncActionsRef.current.thread();
      else syncActionsRef.current.inbox();
    };
    const onVisibility = () => { if (!document.hidden) resume(); };
    const onOnline = () => { lastResumeSync.current = 0; resume(); };
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  useEffect(() => {
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDialog(); };
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey); };
  }, [dialog, dialogBusy]);

  useEffect(() => () => {
    if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
  }, []);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
  }, [body, target?.threadId, target?.communityId]);

  if (!user) {
    return <section className="panel product-workspace-panel"><h2>Messages</h2><p>Sign in to manage private conversations and association chats.</p><button type="button" className="primary-button" onClick={onAccount}>Sign in</button></section>;
  }

  const renderThreadRow = (thread: ChatThread) => {
    const name = threadName(thread);
    const unread = unreadFor(thread);
    const stamp = thread.last_message_at ?? thread.updated_at;
    const preview = threadPreview(thread);
    const muted = mutedIds.has(thread.id);
    const timestamp = relativeTime(stamp);
    const time = timestamp ? <time dateTime={stamp}>{timestamp}</time> : null;
    if (thread.status === 'accepted') {
      return <article className="mp-thread-row" key={thread.id}>
        <button type="button" className="mp-thread-open" aria-label={`Open conversation with ${name}`} disabled={busy} onClick={() => openThread(thread)}>
          <Avatar name={name} url={thread.avatar_url} />
          <span className="mp-thread-copy">
            <span className="mp-thread-top"><b>{name}</b>{time}</span>
            <span className="mp-thread-bottom">
              <span className="mp-thread-preview">{preview}</span>
              {muted && <BellOff size={13} className="mp-row-muted" aria-label="Muted"/>}
              {unread > 0 && <span className="mp-unread" aria-label={`${unread} unread ${unread === 1 ? 'message' : 'messages'}`}>{unread > 99 ? '99+' : unread}</span>}
            </span>
          </span>
        </button>
      </article>;
    }
    return <article className="mp-thread-row mp-thread-row-static" key={thread.id}>
      <div className="mp-thread-static">
        <Avatar name={name} url={thread.avatar_url} />
        <span className="mp-thread-copy">
          <span className="mp-thread-top"><b>{name}</b>{time}</span>
          <span className="mp-thread-preview">{preview}</span>
        </span>
      </div>
      {thread.status === 'requested' && thread.recipient_id === user.id && <div className="mp-thread-actions">
        <button type="button" className="primary-button mp-action-primary" disabled={busy} onClick={() => void respondToRequest(thread, 'accepted')}>Accept request</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void respondToRequest(thread, 'declined')}>Decline</button>
      </div>}
      {thread.status === 'requested' && thread.requester_id === user.id && <p className="mp-thread-status">Waiting for response</p>}
    </article>;
  };

  const acceptedThreads = threads.filter(thread => thread.status === 'accepted');
  const requestThreads = threads.filter(thread => thread.status !== 'accepted');
  const chronological = [...messages].reverse();
  const messageNodes: ReactNode[] = [];
  let lastDay = '';
  for (const message of chronological) {
    const key = dayKey(message.created_at);
    if (key && key !== lastDay) {
      messageNodes.push(<div className="mp-day-divider" key={`day-${key}-${message.id}`} role="separator"><span>{dayDividerLabel(message.created_at)}</span></div>);
      lastDay = key;
    }
    const own = message.sender_id === user.id;
    const author = messageAuthor(message, own);
    messageNodes.push(<div className={`mp-message-row ${own ? 'own' : 'other'}`} key={message.id}>
      {!own && target?.kind === 'group' && <Avatar name={author} url={message.author_avatar_url} className="mp-avatar-sm" />}
      <article className={`chat-bubble mp-bubble ${own ? 'own' : 'other'}`}>
        {!own && target?.kind === 'group' && <b className="mp-bubble-author">{author}</b>}
        {message.body && <p>{message.body}</p>}
        {message.media_id && <PrivatePhoto id={message.media_id}/>}
        <div className="chat-meta mp-bubble-meta">
          <time dateTime={message.created_at} title={`${dayDividerLabel(message.created_at)} · ${clockTime(message.created_at)}`}>{relativeTime(message.created_at)}</time>
          {own && <button type="button" className="text-button mp-hide-button" disabled={busy} onClick={() => void hideMessage(message, target!)}>Hide</button>}
        </div>
      </article>
    </div>);
  }
  if (outgoing) {
    const outKey = dayKey(outgoing.createdAt);
    if (outKey && outKey !== lastDay) {
      messageNodes.push(<div className="mp-day-divider" key={`day-out-${outKey}`} role="separator"><span>{dayDividerLabel(outgoing.createdAt)}</span></div>);
    }
    messageNodes.push(<div className="mp-message-row own" key={`out-${outgoing.clientId}`}>
      <article className={`chat-bubble mp-bubble own mp-bubble-outgoing ${outgoing.failed ? 'failed' : ''}`}>
        {outgoing.body && <p>{outgoing.body}</p>}
        {outgoing.mediaId && <div className="mp-photo-pending"><ImagePlus size={16} aria-hidden="true"/><span>Photo</span></div>}
        <div className="chat-meta mp-bubble-meta">
          <time dateTime={outgoing.createdAt}>{relativeTime(outgoing.createdAt)}</time>
          {outgoing.failed && <>
            <span className="mp-failed-label">Not sent</span>
            <span className="mp-failed-separator" aria-hidden="true">·</span>
            <button type="button" className="text-button mp-retry-bubble" disabled={busy} onClick={() => void retryOutgoing()}>Retry</button>
          </>}
        </div>
      </article>
    </div>);
  }

  const dialogNode = dialog && createPortal(
    <div className="mp-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeDialog(); }}>
      <div className="mp-dialog" role="dialog" aria-modal="true" aria-labelledby="mp-dialog-title" tabIndex={-1} ref={dialogRef}>
        <div className="mp-dialog-head">
          <h3 id="mp-dialog-title">{dialog.title}</h3>
          <button type="button" className="icon-button mp-dialog-close" aria-label="Close dialog" disabled={dialogBusy} onClick={closeDialog}><X size={17}/></button>
        </div>
        {dialog.kind === 'confirm' && <>
          <p className="mp-dialog-copy">{dialog.message}</p>
          {dialogError && <p className="mp-dialog-error" role="alert">{dialogError}</p>}
          <div className="mp-dialog-actions">
            <button type="button" className="outline-button" disabled={dialogBusy} onClick={closeDialog}>Cancel</button>
            <button type="button" className="primary-button mp-danger-button" disabled={dialogBusy} onClick={() => void confirmDialog()}>{dialog.confirmLabel}</button>
          </div>
        </>}
        {dialog.kind === 'rules' && <>
          <p className="mp-dialog-copy mp-dialog-rules">{dialog.rules}</p>
          <div className="mp-dialog-actions"><button type="button" className="outline-button" onClick={closeDialog}>Close</button></div>
        </>}
        {dialog.kind === 'info' && <>
          <p className="mp-dialog-copy"><b>{dialog.heading}</b></p>
          <p className="mp-dialog-copy">{dialog.message}</p>
          <div className="mp-dialog-actions"><button type="button" className="outline-button" onClick={closeDialog}>Close</button></div>
        </>}
        {dialog.kind === 'report' && <form className="mp-report-form" onSubmit={e => void submitReportDialog(e)}>
          <label>Reason<select value={reportReason} disabled={dialogBusy} onChange={e => setReportReason(e.target.value as ReportReasonCode)}>{reportReasons.map(reason => <option key={reason.value} value={reason.value}>{reason.label}</option>)}</select></label>
          <label>Details (optional)<textarea value={reportDetails} maxLength={2000} disabled={dialogBusy} onChange={e => setReportDetails(e.target.value)} placeholder="Tell the review team what happened"/></label>
          {dialogError && <p className="mp-dialog-error" role="alert">{dialogError}</p>}
          <div className="mp-dialog-actions">
            <button type="button" className="outline-button" disabled={dialogBusy} onClick={closeDialog}>Cancel</button>
            <button type="submit" className="primary-button" disabled={dialogBusy}>Send report</button>
          </div>
        </form>}
      </div>
    </div>,
    document.body,
  );

  const hasSavedContent = Boolean(threads.length || groups.length || messages.length || outgoing);
  const canLoadOlder = Boolean(target && (threadCache.current.length > messages.length || (olderAvailable && !offline)));

  return <section className={`panel product-workspace-panel messaging-panel${target ? ' mp-thread-active' : ''}`}>
    {target ? <div className="mp-chat-bar">
      <button type="button" className="icon-button mp-back" aria-label="Back to conversations" title="Back to conversations" disabled={busy} onClick={() => { clearActiveThread(); setMenuOpen(false); setNote(''); setError(''); setErrorRetry(null); void refreshInbox(undefined, { background: true }); }}><ArrowLeft size={19}/></button>
      <div className="mp-chat-identity">
        {target.kind === 'private' ? <Avatar name={target.title} url={target.avatarUrl} className="mp-avatar-md" /> : <GroupAvatar className="mp-avatar-md"/>}
        <div className="mp-chat-title">
          <h2>{target.title}</h2>
          <span>{isMuted ? <><BellOff size={12}/> Muted</> : target.kind === 'group' ? (target.category || 'Group chat') : 'Private chat'}</span>
        </div>
      </div>
      <div className="mp-chat-menu-wrap" ref={menuRef}>
        <button type="button" className="icon-button mp-menu-button" aria-label="Chat options" aria-haspopup="menu" aria-expanded={menuOpen} disabled={busy} onClick={() => setMenuOpen(value => !value)}><MoreVertical size={19}/></button>
        {menuOpen && <div className="mp-menu" role="menu" aria-label="Chat options">
          {target.kind === 'private' ? <>
            <button type="button" role="menuitem" onClick={openProfile}><UserRound size={16}/> View profile</button>
            <button type="button" role="menuitem" onClick={toggleMute}>{isMuted ? <Bell size={16}/> : <BellOff size={16}/>} {isMuted ? 'Unmute' : 'Mute'}</button>
            <button type="button" role="menuitem" onClick={() => openDialog({ kind: 'confirm', action: 'block', title: 'Block this member?', message: 'They will no longer be able to message you, and this chat will close.', confirmLabel: 'Block member' })}><Ban size={16}/> Block member</button>
            <button type="button" role="menuitem" onClick={() => openReportDialog('chat')}><Flag size={16}/> Report</button>
            <button type="button" role="menuitem" onClick={() => openDialog({ kind: 'confirm', action: 'close', title: 'Close this chat?', message: 'You will no longer be able to send messages in this conversation.', confirmLabel: 'Close chat' })}><LogOut size={16}/> Close chat</button>
          </> : <>
            <button type="button" role="menuitem" onClick={openGroupInfo}><Info size={16}/> Group info</button>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); openDialog({ kind: 'rules', title: 'Group rules', rules: target.rules?.trim() || 'This group has not added rules yet.' }); }}><BookOpen size={16}/> Group rules</button>
            <button type="button" role="menuitem" onClick={toggleMute}>{isMuted ? <Bell size={16}/> : <BellOff size={16}/>} {isMuted ? 'Unmute' : 'Mute'}</button>
            <button type="button" role="menuitem" onClick={leaveGroupDialog}><LogOut size={16}/> Leave group</button>
            <button type="button" role="menuitem" onClick={() => openReportDialog('community')}><Flag size={16}/> Report group</button>
          </>}
        </div>}
      </div>
    </div> : <div className="mp-inbox-toolbar">
      <div className="workspace-tabs mp-tabs" role="tablist" aria-label="Message sections">
        <button type="button" role="tab" id="mp-tab-chats" aria-selected={tab === 'chats'} aria-controls="mp-panel-chats" tabIndex={tab === 'chats' ? 0 : -1} onClick={() => setTab('chats')}>Chats</button>
        <button type="button" role="tab" id="mp-tab-groups" aria-selected={tab === 'groups'} aria-controls="mp-panel-groups" tabIndex={tab === 'groups' ? 0 : -1} onClick={() => setTab('groups')}>Groups</button>
        <button type="button" role="tab" id="mp-tab-people" aria-selected={tab === 'people'} aria-controls="mp-panel-people" tabIndex={tab === 'people' ? 0 : -1} onClick={() => setTab('people')}>Find people</button>
      </div>
      <button type="button" className="icon-button mp-refresh" aria-label="Refresh conversations" title="Refresh conversations" disabled={busy || loading} onClick={() => void refreshInbox()}><RefreshCw size={17}/></button>
    </div>}
    {offline && <div className="mp-offline" role="status"><WifiOff size={16} aria-hidden="true"/> {hasSavedContent ? "You're offline. Showing saved messages." : "You're offline. Messages will update when you reconnect."}</div>}
    {error && <div className="mp-error-row">
      <p className="product-status-message error" role="alert">{error}</p>
      {errorRetry && <button type="button" className="outline-button mp-retry" disabled={busy || loading} onClick={() => { if (errorRetry === 'thread') void refreshActiveThread(); else void refreshInbox(undefined, { forceFull: true }); }}>Try again</button>}
    </div>}
    {note && <p className="mp-note" role="status">{note}</p>}
    {target ? <div className="mp-thread-view">
      {canLoadOlder && <div className="mp-thread-tools">
        <button type="button" className="text-button mp-tool-button" disabled={busy || olderBusy} onClick={() => void loadOlderMessages()}>Older messages</button>
      </div>}
      <div className="chat-stream" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions text">
        {!conversationReady && !messages.length && !outgoing && !error && <div className="mp-skeleton mp-skeleton-chat" role="status">
          <span className="mp-sr-only">Loading messages…</span>
          {[0, 1, 2].map(index => <div className={`mp-skeleton-bubble ${index % 2 === 0 ? '' : 'own'}`} key={index} aria-hidden="true"/>)}
        </div>}
        {messageNodes}
        {conversationReady && !messages.length && !outgoing && <div className="mp-empty-chat"><span className="mp-empty-icon"><MessageCircle size={18}/></span><p>No messages yet. Say hi.</p></div>}
      </div>
      {target.writable ? <form className="mp-composer" onSubmit={e => void send(e)}>
        <textarea ref={textareaRef} className="mp-composer-input" aria-label="Message" value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={1} disabled={busy} placeholder="Write a message"/>
        <div className="mp-composer-actions">
          <label className={`mp-photo-picker${photoBusy ? ' mp-photo-picker-busy' : ''}`} title={photoBusy ? 'Uploading photo' : mediaId ? 'Replace photo' : 'Attach photo'}>
            {photoBusy ? <LoaderCircle size={19} className="mp-spinner" aria-hidden="true"/> : <ImagePlus size={19} aria-hidden="true"/>}
            <span className="mp-sr-only">{photoBusy ? 'Uploading photo' : mediaId ? 'Replace photo' : 'Attach photo'}</span>
            <input aria-label="Attach chat photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void photo(file); }}/>
          </label>
          {photoBusy && <span className="mp-sr-only" role="status">Uploading photo…</span>}
          {photoPreview && !photoBusy && <span className="mp-photo-preview" aria-hidden="true"><img src={photoPreview} alt=""/></span>}
          {mediaId && <button type="button" className="text-button mp-remove-photo" disabled={busy} onClick={() => { clearPhotoSelection(); setNote(''); }}>Remove photo</button>}
          <button type="submit" className="mp-send" disabled={busy || (!body.trim() && !mediaId)}><Send size={16} aria-hidden="true"/><span>Send message</span></button>
        </div>
      </form> : <p className="mp-readonly" role="note">You can read this chat but can't post.</p>}
    </div> : <>
      {tab === 'chats' && <div className="mp-tab-panel" role="tabpanel" id="mp-panel-chats" aria-labelledby="mp-tab-chats">
        {loading && !inboxReady && !error && <div className="mp-skeleton" role="status">
          <span className="mp-sr-only">Loading conversations…</span>
          {[0, 1, 2].map(index => <div className="mp-skeleton-row" key={index} aria-hidden="true"><span className="mp-skeleton-avatar"/><span className="mp-skeleton-lines"><span/><span/></span></div>)}
        </div>}
        {(inboxOlder || threads.length === 30) && <div className="mp-pager">
          {inboxOlder && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void refreshInbox(undefined, { forceFull: true })}>Latest conversations</button>}
          {threads.length === 30 && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void refreshInbox(threads.at(-1))}>Older conversations</button>}
        </div>}
        {requestThreads.length > 0 && <section className="mp-section">
          <h2 className="mp-section-title"><MessageCircle size={16} aria-hidden="true"/> Requests</h2>
          <div className="mp-thread-list">{requestThreads.map(renderThreadRow)}</div>
        </section>}
        <section className="mp-section">
          <h2 className="mp-section-title">Private conversations</h2>
          <div className="mp-thread-list">{acceptedThreads.map(renderThreadRow)}</div>
          {inboxReady && !acceptedThreads.length && !requestThreads.length && <div className="mp-empty mp-empty-compact">
            <div className="mp-empty-icon"><MessageCircle size={18}/></div>
            <div><b>No private conversations yet</b><p>Accepted conversations appear here.</p></div>
          </div>}
        </section>
      </div>}
      {tab === 'groups' && <div className="mp-tab-panel" role="tabpanel" id="mp-panel-groups" aria-labelledby="mp-tab-groups">
        {loading && !groupsReady && !error && <div className="mp-skeleton" role="status">
          <span className="mp-sr-only">Loading groups…</span>
          {[0, 1, 2].map(index => <div className="mp-skeleton-row" key={index} aria-hidden="true"><span className="mp-skeleton-avatar"/><span className="mp-skeleton-lines"><span/><span/></span></div>)}
        </div>}
        <section className="mp-section">
          <h2 className="mp-section-title"><UsersRound size={16} aria-hidden="true"/> Association chats</h2>
          <p className="mp-section-hint">Communities you have joined.</p>
          <div className="mp-group-list">
            {groups.map(group => <button type="button" className="chat-group-button mp-group-button" key={group.id} disabled={busy} onClick={() => open({
              communityId: group.id, kind: 'group', title: group.name, writable: group.writable,
              category: group.category_key, rules: group.rules, description: group.description,
            })}>
              <GroupAvatar />
              <div className="mp-group-copy"><b>{group.name}</b><span>{group.category_key}</span></div>
              {mutedIds.has(group.id) ? <BellOff size={15} className="mp-group-muted" aria-label="Muted"/> : !group.writable ? <BellOff size={15} className="mp-group-muted" aria-label="Read only"/> : <ChevronRight size={17} className="mp-group-arrow" aria-hidden="true"/>}
            </button>)}
          </div>
          {groupsReady && !loading && !groups.length && <div className="mp-empty mp-empty-compact">
            <div className="mp-empty-icon"><UsersRound size={18}/></div>
            <div><b>No association chats yet</b><p>Join a community to chat here.</p></div>
          </div>}
        </section>
      </div>}
      {tab === 'people' && <div className="mp-tab-panel" role="tabpanel" id="mp-panel-people" aria-labelledby="mp-tab-people">
        <section className="mp-section">
          <UserSearch user={user} onOpenProfile={onOpenProfile} onOpenThread={thread => { openThread(thread); void refreshInbox(undefined, { forceFull: true }); }} onMessageSuccess={() => void refreshInbox(undefined, { forceFull: true })} />
        </section>
      </div>}
    </>}
    {dialogNode}
  </section>;
}
