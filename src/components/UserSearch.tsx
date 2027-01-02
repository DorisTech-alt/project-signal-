import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { BadgeCheck, GraduationCap, MessageCircle, Search, UserCheck, UserPlus, X } from 'lucide-react';
import { productAction, searchUsers, type UserSearchResult } from '../services/productApi';
import { messagingAction, type ChatThread } from '../services/messagingApi';
import { cacheDelete, cacheGet, cacheList, cacheSet, SEARCH_CACHE_TTL_MS } from '../lib/offlineCache';
import EarlySupporterBadge from './EarlySupporterBadge';
import { feedback } from '../lib/feedback';
import '../styles/user-search.css';

const SEARCH_DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;
const RECENT_LIMIT = 6;
const RESULT_LIMIT = 20;

type UserSearchProps = {
  user: User | null;
  onOpenProfile?: (userId: string) => void;
  onMessageSuccess?: (userId: string) => void;
  onOpenThread?: (thread: ChatThread) => void;
  query?: string;
  onQueryChange?: (value: string) => void;
  hideSearchBar?: boolean;
  hideOfflineStatus?: boolean;
  emptyMessage?: (query: string) => string;
  idleMessage?: string;
};

function normalize(value: string): string {
  return value.trim().replace(/^@/, '').trim();
}

function initials(displayName: string | null | undefined, username: string | null | undefined): string {
  const source = (displayName || username || '').trim();
  if (!source) return 'M';
  const parts = source.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + second).toUpperCase() || first.toUpperCase() || 'M';
}

export default function UserSearch({ user, onOpenProfile, onMessageSuccess, onOpenThread, query: controlledQuery, onQueryChange, hideSearchBar = false, hideOfflineStatus = false, emptyMessage, idleMessage }: UserSearchProps) {
  const [internalQuery, setInternalQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState('');
  const [cached, setCached] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && !navigator.onLine);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNote, setActionNote] = useState('');
  const debounceRef = useRef<number>();
  const requestRef = useRef(0);
  const query = controlledQuery ?? internalQuery;
  const updateQuery = (value: string) => {
    if (controlledQuery === undefined) setInternalQuery(value);
    onQueryChange?.(value);
  };

  const rememberRecent = async (normalized: string) => {
    await cacheDelete(user?.id, 'search-recent', normalized);
    await cacheSet(user?.id, 'search-recent', normalized, normalized);
    const list = await cacheList<string>(user?.id, 'search-recent');
    const keep = list.slice(0, RECENT_LIMIT);
    setRecent(keep.map(item => item.value));
    for (const item of list.slice(RECENT_LIMIT)) await cacheDelete(user?.id, 'search-recent', item.itemId);
  };

  const runSearch = async (raw: string) => {
    const normalized = normalize(raw);
    if (normalized.length < MIN_QUERY_LENGTH) {
      setResults([]); setStatus('idle'); setError(''); setCached(false);
      return;
    }
    const requestId = ++requestRef.current;
    setStatus('loading'); setError(''); setCached(false); setActionError(''); setActionNote('');
    try {
      const rows = await searchUsers(normalized, RESULT_LIMIT);
      if (requestId !== requestRef.current) return;
      setResults(rows); setStatus('ready');
      await cacheSet(user?.id, 'search', normalized, rows, SEARCH_CACHE_TTL_MS);
      await rememberRecent(normalized);
    } catch (e) {
      if (requestId !== requestRef.current) return;
      const saved = await cacheGet<UserSearchResult[]>(user?.id, 'search', normalized);
      if (requestId !== requestRef.current) return;
      if (saved && saved.length) {
        setResults(saved); setStatus('ready'); setCached(true); setError('');
      } else {
        const online = typeof navigator !== 'undefined' && navigator.onLine;
        setResults([]); setStatus('error');
        setError(!online ? "You're offline. Check your connection." : (e instanceof Error && e.message ? e.message : "Couldn't search right now. Try again."));
      }
    }
  };

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const normalized = normalize(query);
    if (normalized.length < MIN_QUERY_LENGTH) {
      setResults([]); setStatus('idle'); setError(''); setCached(false);
      return;
    }
    debounceRef.current = window.setTimeout(() => void runSearch(query), SEARCH_DEBOUNCE_MS);
    return () => { if (debounceRef.current) window.clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, user?.id]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const list = await cacheList<string>(user?.id, 'search-recent');
      if (active) setRecent(list.map(item => item.value).slice(0, RECENT_LIMIT));
    })();
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  const clear = () => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    requestRef.current++;
    updateQuery(''); setResults([]); setStatus('idle'); setError(''); setCached(false); setActionError(''); setActionNote('');
  };

  const toggleFollow = async (row: UserSearchResult) => {
    if (!user || busyId) return;
    setBusyId(row.id); setActionError(''); setActionNote('');
    try {
      const result = await productAction<{ data: { following: boolean } }>({ action: 'set_user_follow', userId: row.id, following: !row.is_following });
      setResults(current => current.map(item => item.id === row.id ? { ...item, is_following: result.data.following } : item));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't update the follow. Try again.");
    } finally {
      setBusyId('');
    }
  };

  const sendMessage = async (row: UserSearchResult) => {
    if (!user || busyId) return;
    setBusyId(row.id); setActionError(''); setActionNote('');
    try {
      const thread = await messagingAction<ChatThread>({ action: 'request_chat', userId: row.id });
      feedback('success');
      if (thread?.id && thread.status === 'accepted' && onOpenThread) {
        onOpenThread({ ...thread, peer_id: row.id, display_name: row.display_name || 'Project Goke member', avatar_url: row.photo_url ?? null });
        return;
      }
      setActionNote('Chat request sent. They must accept before you can message.');
      onMessageSuccess?.(row.id);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't send the request. Try again.");
    } finally {
      setBusyId('');
    }
  };

  const normalizedQuery = normalize(query);
  const showRecent = status === 'idle' && recent.length > 0;
  const showIdleMessage = status === 'idle' && !showRecent && Boolean(idleMessage);
  const showEmpty = status === 'ready' && !results.length && normalizedQuery.length >= MIN_QUERY_LENGTH;

  return (
    <div className="user-search">
      {!hideSearchBar && <div className="user-search-bar">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          className="user-search-input"
          placeholder="Search people by name or @username"
          aria-label="Search people by name or @username"
          value={query}
          maxLength={80}
          autoComplete="off"
          disabled={!user}
          onChange={e => updateQuery(e.target.value)}
        />
        {query && <button type="button" className="icon-button user-search-clear" aria-label="Clear search" onClick={clear}><X size={15} aria-hidden="true" /></button>}
      </div>}
      {!user && <p className="product-status-message user-search-status" role="status">Sign in to search for members.</p>}
      {offline && user && !hideOfflineStatus && <p className="product-status-message user-search-status" role="status">You're offline. Check your connection.</p>}
      {actionNote && <p className="product-status-message user-search-status" role="status">{actionNote}</p>}
      {actionError && <p className="product-status-message error user-search-status" role="alert">{actionError}</p>}
      {status === 'loading' && (
        <div role="status" aria-label="Searching">
          <span className="mp-sr-only">Searching…</span>
          {[0, 1, 2].map(index => (
            <div className="user-search-skeleton" key={index} aria-hidden="true">
              <span className="user-search-skeleton-avatar" />
              <span className="user-search-skeleton-lines"><span /><span /></span>
            </div>
          ))}
        </div>
      )}
      {status === 'error' && error && (
        <div className="user-search-state" role="alert">
          <p>{error}</p>
          <button type="button" className="text-button" onClick={() => void runSearch(query)}>Try again</button>
        </div>
      )}
      {showIdleMessage && <div className="user-search-state" role="status"><p>{idleMessage}</p></div>}
      {showRecent && (
        <div className="user-search-recent">
          <h4>Recent searches</h4>
          <div className="user-search-recent-list">
            {recent.map(item => <button type="button" key={item} className="user-search-recent-chip" onClick={() => updateQuery(item)}>{item}</button>)}
          </div>
        </div>
      )}
      {status === 'ready' && cached && <p className="user-search-cached" role="status">{offline ? "You're offline. Showing saved results." : 'Showing saved results.'}</p>}
      {showEmpty && <div className="user-search-state" role="status"><p>{emptyMessage ? emptyMessage(normalizedQuery) : 'No users found'}</p></div>}
      {status === 'ready' && results.length > 0 && (
        <ul className="user-search-results">
          {results.map(row => (
            <li className="user-search-row" key={row.id}>
              <span className="user-search-avatar">{row.photo_url ? <img src={row.photo_url} alt="" /> : initials(row.display_name, row.username)}</span>
              <span className="user-search-body">
                <span className="user-search-name-row">
                  <span className="user-search-name">{row.display_name || 'Project Goke member'}</span>
                  {row.verified && <BadgeCheck size={15} className="user-search-verified" aria-label="Verified" />}
                  {row.student && <GraduationCap size={15} className="user-search-student" aria-label="Student" />}
                  {row.early_supporter && <EarlySupporterBadge compact />}
                </span>
                {row.username && <span className="user-search-username">@{row.username}</span>}
                {(row.city || row.state_name) && <span className="user-search-location">{[row.city, row.state_name].filter(Boolean).join(', ')}</span>}
                <span className="user-search-actions">
                  <button type="button" className="user-search-action" onClick={() => onOpenProfile?.(row.id)}>View profile</button>
                  <button type="button" className="user-search-action" disabled={!!busyId} onClick={() => void toggleFollow(row)}>
                    {row.is_following ? <><UserCheck size={15} aria-hidden="true" /> Following</> : <><UserPlus size={15} aria-hidden="true" /> Follow</>}
                  </button>
                  <button type="button" className="user-search-action" disabled={!!busyId} onClick={() => void sendMessage(row)}><MessageCircle size={15} aria-hidden="true" /> Message</button>
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}