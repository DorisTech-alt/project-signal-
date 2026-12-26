import { useEffect, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { isAndroidDevice } from '../lib/deviceNotifications';
import { getNewsReporterQueue, reviewNewsReporter, type NewsReporterReviewItem } from '../services/productApi';
import { formatStatus } from '../lib/presentation';
import { RefreshCw, ShieldCheck } from 'lucide-react';

export default function NewsReporterReviewPanel({ roles, aal }: { roles: string[]; aal: string }) {
  // Reporter verification is a web-only editorial workflow and is absent from Android APK routes.
  const webOnly = !isAndroidDevice() && Capacitor.getPlatform() === 'web';
  const allowed = webOnly && aal === 'aal2' && roles.some(role => ['admin', 'editor'].includes(role));
  const [requests, setRequests] = useState<NewsReporterReviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!allowed) { setRequests([]); return; }
    let active = true;
    setLoading(true); setError('');
    void getNewsReporterQueue()
      .then((items) => { if (active) setRequests(items); })
      .catch((cause) => {
        if (active) setError(!navigator.onLine
          ? 'You are offline. Connect to the internet to load reporter applications.'
          : cause instanceof Error ? cause.message : 'Reporter applications could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [allowed, revision]);

  if (!allowed) return null;

  const decide = async (event: FormEvent<HTMLFormElement>, userId: string) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true); setMessage(''); setError('');
    try {
      await reviewNewsReporter(userId, String(values.decision) as 'approve' | 'reject', String(values.reason));
      form.reset();
      setMessage('Reporter decision recorded.');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The reporter decision could not be saved.');
    } finally { setBusy(false); }
  };

  return <section className="panel product-workspace-panel" aria-label="News reporter review">
    <div className="section-title-line"><div><span className="eyebrow">WEB EDITORIAL</span><h3>News reporter applications</h3><p>Approve verified reporters before they can submit stories or join the Reporters group.</p></div><button type="button" className="outline-button" disabled={loading || busy} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={15}/> Refresh applications</button></div>
    {message && <div className="product-status-message" role="status">{message}</div>}
    {error && <div className="product-status-message error" role="alert">{error}</div>}
    {loading ? <div className="product-empty" role="status">Loading reporter applications…</div>
      : requests.length === 0 ? <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><ShieldCheck size={22}/></div><h4>No reporter applications to review</h4><p>New applications appear here for administrator or editor review.</p></div>
      : <div className="product-list-stack">{requests.map((item) => <article className="product-data-card sponsor-request-row" key={item.user_id}>
        <div className="sponsor-request-top"><div><h4>{item.display_name}</h4><p className="settings-help">{formatStatus(item.account_type)} account · Applied {new Date(item.created_at).toLocaleDateString()}</p></div><span className="sponsor-request-status">{formatStatus(item.status)}</span></div>
        {item.note && <p className="settings-help">Application note: {item.note}</p>}
        <form className="product-workspace-form" onSubmit={(event) => void decide(event, item.user_id)}>
          <label htmlFor={`reporter-decision-${item.user_id}`}>Decision<select id={`reporter-decision-${item.user_id}`} name="decision" defaultValue="approve"><option value="approve">Approve reporter</option><option value="reject">Decline application</option></select></label>
          <label htmlFor={`reporter-reason-${item.user_id}`}>Review reason<textarea id={`reporter-reason-${item.user_id}`} name="reason" required minLength={5} maxLength={1000} placeholder="Describe the checks you completed."/></label>
          <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving decision…' : 'Save reporter decision'}</button>
        </form>
      </article>)}</div>}
  </section>;
}
