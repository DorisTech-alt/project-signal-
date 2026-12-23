import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { Bell, RefreshCw } from 'lucide-react';
import { messagingAction, type AppNotice } from '../services/messagingApi';
import { productAction } from '../services/productApi';
import { enableDeviceNotifications, disableDeviceNotifications, isAndroidDevice } from '../lib/deviceNotifications';
function rememberedPush() { try { return localStorage.getItem('signal:push-enabled') === 'on'; } catch { return false; } }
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
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [admin, setAdmin] = useState(false);
  const [push, setPush] = useState(rememberedPush), [older, setOlder] = useState(false), [hasMore, setHasMore] = useState(false);
  const lock = useRef(false), loadId = useRef(0);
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
    let active = true;
    setItems([]); setAdmin(false); setOlder(false); setError(''); setMessage('');
    if (!user) { setLoading(false); return; }
    void load();
    const staffAccess = () => void productAction<{ data: { roles: string[]; aal: string } }>({ action: 'get_account_access' })
      .then(result => { if (active) setAdmin(result.data.aal === 'aal2' && result.data.roles.includes('admin')); }).catch(() => { if (active) setAdmin(false); });
    staffAccess();
    const ready = () => { setPush(true); setMessage('Device notifications enabled.'); setBusy(false); };
    const failed = () => { setPush(false); setMessage('Device registration failed. Check Firebase configuration and try again.'); setBusy(false); };
    const update = () => { if (!document.hidden && !lock.current) void load(); };
    window.addEventListener('signal:push-ready', ready); window.addEventListener('signal:push-failed', failed);
    window.addEventListener('signal:inbox-update', update); window.addEventListener('signal:security-updated', staffAccess);
    return () => { active = false; ++loadId.current; window.removeEventListener('signal:push-ready', ready); window.removeEventListener('signal:push-failed', failed); window.removeEventListener('signal:inbox-update', update); window.removeEventListener('signal:security-updated', staffAccess); };
  }, [user?.id]);
  const openNotice = async (notice: AppNotice) => { if (!notice.read_at) await mark(notice.id); onOpenNotice(notice); };
  const mark = async (id: string) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await messagingAction({ action: 'read_notice', id }); ++loadId.current; setLoading(false); setItems(rows => rows.map(row => row.id === id ? { ...row, read_at: new Date().toISOString() } : row)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Update failed.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    const form = event.currentTarget, values = Object.fromEntries(new FormData(form));
    try { await messagingAction({ action: 'admin_notice', ...values }); form.reset(); setMessage('Notification added to the recipient’s inbox. Device delivery depends on their settings.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Notification could not be sent.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const device = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage(''); setError('');
    try { if (push) { await disableDeviceNotifications(); setPush(false); setMessage('Device notifications disabled.'); } else { await enableDeviceNotifications(); setMessage('Device registration requested.'); } }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Device notifications unavailable.'); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!user) return <section className="panel product-workspace-panel notification-inbox-panel"><h2>Notifications</h2><p>Sign in to view your account updates.</p><button className="primary-button" onClick={onAccount}>Sign in</button></section>;
  const grouped = items.length > 1;
  const todayItems = grouped ? items.filter(notice => isToday(notice.created_at)) : [];
  const earlierItems = grouped ? items.filter(notice => !isToday(notice.created_at)) : [];
  const renderNotice = (notice: AppNotice) => <article className={`notice-card ${notice.read_at ? '' : 'unread'}`} key={notice.id}>
    <button type="button" className="notice-open-button" onClick={() => void openNotice(notice)} aria-label={`Open notification: ${notice.title}`}><span className="notice-open-copy"><span className="notice-title-line"><b>{notice.title}</b>{!notice.read_at && <span className="notice-unread-dot" aria-hidden="true"/>}</span><span>{notice.body}</span><small><time dateTime={notice.created_at}>{relativeTimestamp(notice.created_at)}</time></small><em>View details <span aria-hidden="true">→</span></em></span></button>
    {!notice.read_at && <button type="button" className="text-button notice-mark-read" disabled={busy} onClick={() => void mark(notice.id)}>Mark as read</button>}
  </article>;
  return <section className="panel product-workspace-panel notification-inbox-panel">
    <div className="notification-toolbar">
      <div className="notification-toolbar-actions">
        {older && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void load()}>Latest notifications</button>}
        {hasMore && <button type="button" className="text-button" disabled={busy || loading} onClick={() => void load(items.at(-1))}>Older notifications</button>}
      </div>
      <button type="button" className="icon-button notification-refresh" aria-label="Refresh inbox" title="Refresh inbox" disabled={busy || loading} onClick={() => void load()}><RefreshCw size={17}/></button>
    </div>
    {loading && <p role="status">Loading inbox…</p>}
    {error && <div className="product-status-message error" role="alert">{error}<button type="button" className="outline-button" disabled={busy || loading} onClick={() => void load()}>Retry inbox</button></div>}
    {!loading && !error && !items.length && <div className="empty-state compact-empty notification-empty" role="status"><div className="empty-illustration"><Bell size={24}/></div><h3>You’re all caught up</h3><p>New account, group and private chat updates will appear here.</p></div>}
    {grouped ? <>
      {todayItems.length > 0 && <section className="notification-group"><h3>Today</h3>{todayItems.map(renderNotice)}</section>}
      {earlierItems.length > 0 && <section className="notification-group"><h3>Earlier</h3>{earlierItems.map(renderNotice)}</section>}
    </> : items.map(renderNotice)}
    <details><summary>Device notifications</summary>{isAndroidDevice() ? <button type="button" className="outline-button" disabled={busy} onClick={() => void device()}>{push ? 'Disable device notifications' : 'Enable device notifications'}</button> : <p>Open the Android app to manage device notifications.</p>}</details>
    {admin && <details><summary>Send an administrator update</summary><p>Send to one account at a time. Up to ten updates per hour. Avoid sensitive information.</p><form className="product-workspace-form" onSubmit={event => void send(event)}><label>Recipient account ID<input name="userId" required pattern="[a-fA-F0-9-]{36}" maxLength={36}/></label><label>Notification title<input name="title" required minLength={3} maxLength={120}/></label><label>Notification message<textarea name="body" required minLength={1} maxLength={1000}/></label><button className="primary-button" disabled={busy}>Send notification</button></form></details>}
    {message && <p role="status">{message}</p>}
  </section>;
}
