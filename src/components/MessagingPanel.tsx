import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Ban, Bell, BellOff, BookOpen, ChevronRight, Flag, ImagePlus, Info, LogOut,
  MessageCircle, MoreVertical, RefreshCw, Send, UserRound, UsersRound, WifiOff, X,
} from 'lucide-react';
import { fetchCommunities, fetchMyMemberships, productAction, type Community } from '../services/productApi';
import { messagingAction, uploadAppPhoto, MessagingError, type ChatMessage, type ChatThread } from '../services/messagingApi';
import { submitReport, type ReportReasonCode } from '../services/reportApi';
import PrivatePhoto from './PrivatePhoto';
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
  if (!name || looksLikeRawId(name)) return 'Project Signal member';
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
  if (!name || name === 'Member' || looksLikeRawId(name)) return 'Project Signal member';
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
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorRetry, setErrorRetry] = useState<'inbox' | 'thread' | null>(null);
  const [note, setNote] = useState('');
  const [older, setOlder] = useState(false);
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

  const inboxRequest = useRef(0);
  const lock = useRef(false);
  const draft = useRef<{ key: string; fingerprint: string } | null>(null);
  const backoff = useRef(0);
  const requestId = useRef(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const readStorageKey = user ? `signal:chat-read:${user.id}` : '';
  const targetKey = target ? (target.threadId ?? target.communityId ?? '') : '';
  const isMuted = Boolean(targetKey && mutedIds.has(targetKey));

  const refresh = async (cursor?: ChatThread) => {
    if (!user) return;
    const sequence = ++inboxRequest.current;
    setLoading(true); setError(''); setErrorRetry(null);
    const results = await Promise.allSettled([
      messagingAction<{ threads: ChatThread[] }>({ action: 'inbox', ...(cursor ? { before: cursor.updated_at, beforeId: cursor.id } : {}) }),
      fetchCommunities(),
      fetchMyMemberships(),
    ]);
    if (sequence !== inboxRequest.current) return;
    const [inbox, communities, members] = results;
    const failures: string[] = [];
    if (inbox.status === 'fulfilled' && Array.isArray(inbox.value?.threads)) {
      setThreads(inbox.value.threads); setInboxOlder(Boolean(cursor)); setInboxReady(true);
    } else {
      setInboxReady(false); failures.push('Private chats could not be loaded. Please refresh conversations.');
    }
    if (communities.status === 'fulfilled' && members.status === 'fulfilled') {
      const communityRows = Array.isArray(communities.value) ? communities.value : [];
      const membershipRows = Array.isArray(members.value) ? members.value : [];
      setGroups(communityRows
        .filter(c => membershipRows.some(m => m.community_id === c.id && ['active', 'muted'].includes(m.status)))
        .map(c => ({ ...c, writable: membershipRows.find(m => m.community_id === c.id)?.status === 'active' })));
      setGroupsReady(true);
    } else {
      setGroupsReady(false); failures.push('Association chats could not be loaded. Please refresh conversations.');
    }
    if (failures.length) { setError(failures.join(' ')); setErrorRetry('inbox'); }
    setLoading(false);
  };

  const read = async (t: Target, cursor?: ChatMessage) => {
    const sequence = ++requestId.current;
    try {
      const items = await messagingAction<ChatMessage[]>({
        action: 'messages', threadId: t.threadId, communityId: t.communityId,
        ...(cursor ? { before: cursor.created_at, beforeId: cursor.id } : {}),
      });
      if (sequence !== requestId.current) return;
      if (!Array.isArray(items)) throw new Error('Messages could not be loaded. Please try again.');
      setError(''); setErrorRetry(null); setConversationReady(true); setMessages(items); setOlder(Boolean(cursor)); backoff.current = 0;
    } catch (e) {
      if (sequence !== requestId.current) return;
      setError(e instanceof Error ? e.message : 'Conversation unavailable.');
      setErrorRetry('thread');
      backoff.current = Date.now() + Math.max(60000, e instanceof MessagingError ? e.retryAfter * 1000 : 60000);
    }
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
    requestId.current++;
    setTarget(next); setMessages([]); setConversationReady(false);
    setBody(''); setMediaId(''); setError(''); setErrorRetry(null); setNote('');
    setOutgoing(null); setMenuOpen(false); setDialog(null); setDialogError('');
    draft.current = null; setOlder(false);
    void read(next);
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
      await refresh();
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

  const request = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (lock.current) return;
    const form = e.currentTarget;
    const id = String(new FormData(form).get('userId') ?? '').trim();
    void run({ action: 'request_chat', userId: id }, 'Chat request sent. The recipient must accept before you can message.').then(ok => { if (ok) form.reset(); });
  };

  const deliver = async (t: Target, content: { body: string; mediaId: string | null; clientId: string }) => {
    const destination = t.threadId ? { threadId: t.threadId } : { communityId: t.communityId };
    setOutgoing({ clientId: content.clientId, body: content.body, mediaId: content.mediaId, failed: false, createdAt: new Date().toISOString() });
    setError(''); setErrorRetry(null); setNote('');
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
    setBody(''); setMediaId(''); draft.current = null;
    feedback('success');
    await read(t);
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
    lock.current = true; setBusy(true); setError(''); setErrorRetry(null); setNote('Preparing photo…');
    try {
      const destination = target.threadId ? { threadId: target.threadId } : { communityId: target.communityId };
      setMediaId(await uploadAppPhoto(file, { purpose: 'chat', ...destination }));
      setNote('Photo ready. Send it with your message.');
    } catch (e) {
      setNote('');
      setError(e instanceof Error ? e.message : 'Photo upload failed.');
      setErrorRetry(null);
    } finally {
      lock.current = false; setBusy(false);
    }
  };

  const hideMessage = async (message: ChatMessage, t: Target) => {
    if (lock.current) return;
    if (!window.confirm('Hide this message?')) return;
    const ok = await run({ action: 'hide_message', id: message.id }, 'Message hidden.');
    if (ok) await read(t);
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
    try {
      if (dialog.action === 'block') {
        if (!target.peerId) throw new Error('Member unavailable.');
        await productAction({ action: 'block_user', userId: target.peerId });
        setDialog(null); setTarget(null); setOutgoing(null); setNote('Member blocked.');
        await refresh(); feedback('success');
      } else if (dialog.action === 'close') {
        if (!target.threadId) throw new Error('Conversation unavailable.');
        await messagingAction({ action: 'respond_chat', threadId: target.threadId, decision: 'closed' });
        setDialog(null); setTarget(null); setOutgoing(null); setNote('Conversation closed.');
        await refresh(); feedback('success');
      } else {
        if (!target.communityId) throw new Error('Group unavailable.');
        await productAction({ action: 'leave_community', communityId: target.communityId });
        setDialog(null); setTarget(null); setOutgoing(null); setNote('You left the group.');
        await refresh(); feedback('success');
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

  useEffect(() => {
    void refresh();
    return () => { inboxRequest.current++; requestId.current++; };
  }, [user?.id]);

  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && navigator.onLine && !lock.current && !older && Date.now() >= backoff.current) void read(target);
    }, 30000);
    return () => { window.clearInterval(timer); requestId.current++; };
  }, [target, older]);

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

  return <section className="panel product-workspace-panel messaging-panel">
    {target ? <div className="mp-chat-bar">
      <button type="button" className="icon-button mp-back" aria-label="Back to conversations" title="Back to conversations" disabled={busy} onClick={() => { requestId.current++; setTarget(null); setOutgoing(null); setMenuOpen(false); setNote(''); void refresh(); }}><ArrowLeft size={19}/></button>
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
            <button type="button" role="menuitem" onClick={() => openDialog({ kind: 'confirm', action: 'block', title: 'Block this member?', message: 'They will no longer be able to message you, and this chat will close.', confirmLabel: 'Block member' })}><Ban size={16}/> Block</button>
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
    </div> : <div className="mp-header">
      <div className="mp-header-title">
        <span className="mp-header-icon" aria-hidden="true"><MessageCircle size={19}/></span>
        <div><h2>Your conversations</h2><p>Private and group chats.</p></div>
      </div>
      <button type="button" className="icon-button mp-refresh" aria-label="Refresh conversations" title="Refresh conversations" disabled={busy || loading} onClick={() => void refresh()}><RefreshCw size={17}/></button>
    </div>}
    {offline && <div className="mp-offline" role="status"><WifiOff size={16} aria-hidden="true"/> You are offline. Messages will update when you reconnect.</div>}
    {error && <div className="mp-error-row">
      <p className="product-status-message error" role="alert">{error}</p>
      {errorRetry && <button type="button" className="outline-button mp-retry" disabled={busy || loading} onClick={() => { if (errorRetry === 'thread' && target) void read(target); else void refresh(); }}>Try again</button>}
    </div>}
    {note && <p className="mp-note" role="status">{note}</p>}
    {target ? <div className="mp-thread-view">
      <div className="mp-thread-tools">
        <button type="button" className="text-button mp-tool-button" disabled={busy} onClick={() => void read(target)}><RefreshCw size={14}/> Refresh messages</button>
        {messages.length === 30 && <button type="button" className="text-button mp-tool-button" disabled={busy} onClick={() => void read(target, messages.at(-1))}>Older messages</button>}
      </div>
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
          <label className="mp-photo-picker" title={mediaId ? 'Replace photo' : 'Attach photo'}>
            <ImagePlus size={19} aria-hidden="true"/>
            <span className="mp-sr-only">{mediaId ? 'Replace photo' : 'Attach photo'}</span>
            <input aria-label="Attach chat photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void photo(file); }}/>
          </label>
          {mediaId && <button type="button" className="text-button mp-remove-photo" disabled={busy} onClick={() => setMediaId('')}>Remove photo</button>}
          <button type="submit" className="mp-send" disabled={busy || (!body.trim() && !mediaId)}><Send size={16} aria-hidden="true"/><span>Send message</span></button>
        </div>
      </form> : <p className="mp-readonly" role="note">You can read this chat but can't post.</p>}
    </div> : <>
      {loading && !inboxReady && !groupsReady && !error && <div className="mp-skeleton" role="status">
        <span className="mp-sr-only">Loading conversations…</span>
        {[0, 1, 2].map(index => <div className="mp-skeleton-row" key={index} aria-hidden="true"><span className="mp-skeleton-avatar"/><span className="mp-skeleton-lines"><span/><span/></span></div>)}
      </div>}
      {(inboxOlder || threads.length === 30) && <div className="mp-pager">
        {inboxOlder && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void refresh()}>Latest conversations</button>}
        {threads.length === 30 && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void refresh(threads.at(-1))}>Older conversations</button>}
      </div>}
      <section className="mp-section">
        <h3 className="mp-section-title">Private chats</h3>
        <div className="mp-thread-list">{threads.map(renderThreadRow)}</div>
        {inboxReady && !threads.length && <div className="mp-empty mp-empty-compact">
          <div className="mp-empty-icon"><MessageCircle size={18}/></div>
          <div><b>No private chats yet</b><p>Accepted conversations appear here.</p></div>
        </div>}
      </section>
      <section className="mp-section">
        <h3 className="mp-section-title"><UsersRound size={16} aria-hidden="true"/> Association chats</h3>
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
      <details className="mp-start-chat">
        <summary>Start a private conversation</summary>
        <p>Use a member’s account ID. They must accept your request.</p>
        <form className="mp-request-form" onSubmit={request}>
          <label>Member account ID<input name="userId" required pattern="[a-fA-F0-9-]{36}" maxLength={36}/></label>
          <button type="submit" className="primary-button" disabled={busy}>Request private chat</button>
        </form>
        <p className="mp-share-id">Your account ID: <span className="account-share-id">{user.id}</span></p>
      </details>
    </>}
    {dialogNode}
  </section>;
}
