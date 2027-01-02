import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Bell, RefreshCw, Search } from 'lucide-react';
import { messagingAction, type AppNotice } from '../services/messagingApi';
function relativeTimestamp(value: string, now = Date.now()) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, now - time);
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  const date = new Date(time);
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDifference = Math.round((startOfToday - startOfDate) / 86_400_000);
  if (dayDifference === 0) return `${Math.floor(diff / 3_600_000)}h`;
  if (dayDifference === 1) return 'Yesterday';
  const sameYear = date.getFullYear() === today.getFullYear();
  return date.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
function isToday(value: string, now = Date.now()) {
  const date = new Date(value);
  const today = new Date(now);
  return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
}
export default function NotificationInbox({ user, onAccount, onOpenNotice }: { user: User | null; onAccount: () => void; onOpenNotice: (notice: AppNotice) => void }) {
  const [items, setItems] = useState<AppNotice[]>([]), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [older, setOlder] = useState(false), [hasMore, setHasMore] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false), [query, setQuery] = useState('');
  const lock = useRef(false), loadId = useRef(0), searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen]);
  const load = async (cursor?: AppNotice) => {
    if (!user) return;
    const stamp = ++loadId.current;
    setLoading(true); setError('');
    try {
      const data = await messagingAction<AppNotice[]>({ action: 'notifications', ...(cursor ? { before: cursor.created_at, beforeId: cursor.id } : {}) });
      if (!Array.isArray(data)) throw new Error('The inbox could not be loaded. Please try again.');
      if (stamp !== loadId.current) return;
      setItems(current => cursor ? [...current, ...data.filter(row => !current.some(existing => existing.id === row.id))] : data); setOlder(Boolean(cursor)); setHasMore(data.length === 30);
    } catch (cause) {
      if (stamp === loadId.current) setError(!navigator.onLine ? 'You’re offline. Connect to the internet and try again.' : cause instanceof Error ? cause.message : 'Inbox unavailable.');
    }
    finally { if (stamp === loadId.current) setLoading(false); }
  };
  useEffect(() => {
    setItems([]); setOlder(false); setError('');
    if (!user) { setLoading(false); return; }
    void load();
    const update = () => { if (!document.hidden && !lock.current) void load(); };
    window.addEventListener('signal:inbox-update', update);
    return () => { ++loadId.current; window.removeEventListener('signal:inbox-update', update); };
  }, [user?.id]);
  const openNotice = async (notice: AppNotice) => { if (!notice.read_at) await mark(notice.id); onOpenNotice(notice); };
  const mark = async (id: string) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await messagingAction({ action: 'read_notice', id }); ++loadId.current; setLoading(false); setItems(rows => rows.map(row => row.id === id ? { ...row, read_at: new Date().toISOString() } : row)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Update failed.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const markAll = async () => {
    const unread = items.filter(notice => !notice.read_at);
    if (!unread.length || lock.current) return;
    lock.current = true; setBusy(true); setError(''); ++loadId.current; setLoading(false);
    try {
      for (const notice of unread) {
        await messagingAction({ action: 'read_notice', id: notice.id });
        setItems(rows => rows.map(row => row.id === notice.id ? { ...row, read_at: new Date().toISOString() } : row));
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Update failed.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const heading = <div className="notification-heading">
    <h1 id="page-title" tabIndex={-1}>Notifications</h1>
    {user && <div className="notification-heading-actions">
      <button type="button" className="text-button notification-mark-all" disabled={busy || loading || !items.some(notice => !notice.read_at)} onClick={() => void markAll()}>Mark all read</button>
      <button type="button" className="icon-button notification-search-toggle" aria-label={searchOpen ? 'Close notification search' : 'Search notifications'} aria-expanded={searchOpen} aria-controls="notification-search" title={searchOpen ? 'Close notification search' : 'Search notifications'} onClick={() => { setSearchOpen(open => !open); setQuery(''); }}><Search size={16}/></button>
      <button type="button" className="icon-button notification-refresh" aria-label="Refresh inbox" title="Refresh inbox" disabled={busy || loading} onClick={() => void load()}><RefreshCw size={16}/></button>
    </div>}
  </div>;
  if (!user) return <section className="panel product-workspace-panel notification-inbox-panel">{heading}<p>Sign in to view your account updates.</p><button className="primary-button" onClick={onAccount}>Sign in</button></section>;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleItems = normalizedQuery ? items.filter(notice => `${notice.title} ${notice.body}`.toLocaleLowerCase().includes(normalizedQuery)) : items;
  const grouped = visibleItems.length > 1;
  const todayItems = grouped ? visibleItems.filter(notice => isToday(notice.created_at)) : [];
  const earlierItems = grouped ? visibleItems.filter(notice => !isToday(notice.created_at)) : [];
  const renderNotice = (notice: AppNotice) => <article className={`notice-card ${notice.read_at ? '' : 'unread'}`} key={notice.id}>
    <button type="button" className="notice-open-button" onClick={() => void openNotice(notice)} aria-label={`Open notification: ${notice.title}`}><span className="notice-open-copy"><span className="notice-title-line"><b>{notice.title}</b>{!notice.read_at && <span className="notice-unread-dot" aria-hidden="true"/>}</span><span>{notice.body}</span><small><time dateTime={notice.created_at}>{relativeTimestamp(notice.created_at)}</time></small><em>View details <span aria-hidden="true">→</span></em></span></button>
    {!notice.read_at && <button type="button" className="text-button notice-mark-read" disabled={busy} onClick={() => void mark(notice.id)}>Mark as read</button>}
  </article>;
  return <section className="panel product-workspace-panel notification-inbox-panel">
    {heading}
    {searchOpen && <div className="notification-search" id="notification-search" role="search"><Search size={15} aria-hidden="true"/><input ref={searchInput} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search notifications" aria-label="Filter notifications" /></div>}
    {loading && <p role="status">Loading inbox…</p>}
    {error && <div className="product-status-message error" role="alert">{error}<button type="button" className="outline-button" disabled={busy || loading} onClick={() => void load()}>Retry inbox</button></div>}
    {!loading && !error && !items.length && <div className="empty-state compact-empty notification-empty" role="status"><div className="empty-illustration"><Bell size={24}/></div><h3>You’re all caught up</h3><p>New account, group and private chat updates will appear here.</p></div>}
    {!loading && !error && items.length > 0 && normalizedQuery && !visibleItems.length && <div className="notification-empty notification-search-empty" role="status"><h3>No matching notifications</h3><p>Try a different word or clear your search.</p></div>}
    {grouped ? <>
      {todayItems.length > 0 && <section className="notification-group"><h3>Today</h3>{todayItems.map(renderNotice)}</section>}
      {earlierItems.length > 0 && <section className="notification-group"><h3>Earlier</h3>{earlierItems.map(renderNotice)}</section>}
    </> : visibleItems.map(renderNotice)}
    {(older || hasMore) && <div className="notification-pagination">
      {older && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void load()}>Latest notifications</button>}
      {hasMore && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void load(items.at(-1))}>Older notifications</button>}
    </div>}
  </section>;
}
