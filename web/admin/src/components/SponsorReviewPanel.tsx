import { useEffect, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { isAndroidDevice } from '../lib/deviceNotifications';
import { getSponsorReviewQueue, reviewSponsorRequest, type SponsorReviewRequest } from '../services/productApi';
import { formatStatus } from '../lib/presentation';
import PrivatePhoto from './PrivatePhoto';
import { RefreshCw, ShieldCheck } from 'lucide-react';

export default function SponsorReviewPanel({ roles, aal }: { roles: string[]; aal: string }) {
  // Sponsor verification is a web-only administrative workflow and is absent from Android APK routes.
  const webOnly = !isAndroidDevice() && Capacitor.getPlatform() === 'web';
  const allowed = webOnly && roles.includes('admin') && aal === 'aal2';
  const [requests, setRequests] = useState<SponsorReviewRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!allowed) { setRequests([]); return; }
    let active = true;
    setLoading(true); setError('');
    void getSponsorReviewQueue()
      .then((items) => { if (active) setRequests(items); })
      .catch((cause) => {
        if (active) setError(!navigator.onLine
          ? 'You are offline. Connect to the internet to load sponsor requests.'
          : cause instanceof Error ? cause.message : 'Sponsor requests could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [allowed, revision]);

  if (!allowed) return null;

  const decide = async (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true); setMessage(''); setError('');
    try {
      await reviewSponsorRequest(id, String(values.decision) as 'approve' | 'decline' | 'fulfill', String(values.reason));
      form.reset();
      setMessage('Sponsor review decision recorded.');
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The sponsor review decision could not be saved.');
    } finally { setBusy(false); }
  };

  const amount = (minorUnits: number, currency: string) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(minorUnits / 100);

  return <section className="panel product-workspace-panel" aria-label="Sponsor contribution review">
    <div className="section-title-line"><div><span className="eyebrow">WEB ADMINISTRATION</span><h3>Sponsor contribution review</h3><p>Verify submissions before they appear in the public showcase. Approve, decline or mark a contribution fulfilled with a recorded reason.</p></div><button type="button" className="outline-button" disabled={loading || busy} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={15}/> Refresh queue</button></div>
    {message && <div className="product-status-message" role="status">{message}</div>}
    {error && <div className="product-status-message error" role="alert">{error}</div>}
    {loading ? <div className="product-empty" role="status">Loading sponsor contributions…</div>
      : requests.length === 0 ? <div className="empty-state compact-empty" role="status"><div className="empty-illustration"><ShieldCheck size={22}/></div><h4>No sponsor contributions to review</h4><p>Submitted contributions will appear here for administrator verification.</p></div>
      : <div className="product-list-stack">{requests.map((item) => <article className="product-data-card sponsor-request-row" key={item.id}>
        <div className="sponsor-request-top"><div><h4>{item.item_title} · {item.quantity}</h4><p className="settings-help">{item.sponsor_name} · {item.institution_name} · {item.state_name} · {item.support_type} · {item.target_country}</p></div><span className={`sponsor-request-status ${item.status}`}>{formatStatus(item.status)}</span></div>
        <p className="settings-help">Worth {amount(item.estimated_value_kobo, item.currency)} · Submitted {new Date(item.created_at).toLocaleDateString()}</p>
        {item.review_reason && <p className="settings-help">Latest review note: {item.review_reason}</p>}
        {item.has_photo && <PrivatePhoto id={item.id} sponsor review/>}
        <form className="product-workspace-form" onSubmit={(event) => void decide(event, item.id)}>
          <label htmlFor={`sponsor-decision-${item.id}`}>Decision<select id={`sponsor-decision-${item.id}`} name="decision" defaultValue={item.status === 'approved' ? 'fulfill' : 'approve'}><option value="approve">Approve and publish</option><option value="decline">Decline</option>{item.status === 'approved' && <option value="fulfill">Mark fulfilled</option>}</select></label>
          <label htmlFor={`sponsor-reason-${item.id}`}>Review reason<textarea id={`sponsor-reason-${item.id}`} name="reason" required minLength={5} maxLength={1000} placeholder="Describe the checks you completed."/></label>
          <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving decision…' : 'Save sponsor decision'}</button>
        </form>
      </article>)}</div>}
  </section>;
}
