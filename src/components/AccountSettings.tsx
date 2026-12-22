import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogOut, ShieldCheck } from 'lucide-react';
import ContactSettings from './ContactSettings';
import InteractionSettings from './InteractionSettings';
import AccountSecurity from './AccountSecurity';
import ChangePassword from './ChangePassword';
import VerificationOverview from './VerificationOverview';
import StudentVerificationPanel from './StudentVerificationPanel';
import KycPanel from './KycPanel';
import AdminConsole from './AdminConsole';
import StudentVerificationReview from './StudentVerificationReview';
import KycReview from './KycReview';
import { fetchMyPrivacyRequests, submitPrivacyRequest, type PrivacyRequest } from '../services/privacyApi';
import { productAction } from '../services/productApi';

type ClosureChoice = 'deactivate' | 'delete';
const staffRoles = ['admin','moderator','support','editor','community_moderator','campaign_reviewer','finance_reviewer'];

export default function AccountSettings({ user, busy, message, onSignOut }: { user: User; busy: boolean; message: string; onSignOut: () => void }) {
  const [canStaff, setCanStaff] = useState(false);
  useEffect(() => {
    let active = true;
    void productAction<{data:{roles:string[]}}>({action:'get_account_access'}).then(result => {
      if (active) setCanStaff(Array.isArray(result.data?.roles) && result.data.roles.some(role => staffRoles.includes(role)));
    }).catch(() => { if (active) setCanStaff(false); });
    return () => { active = false; };
  }, [user.id]);

  return <div className="account-settings-page">
    <section className="account-settings-group" id="settings-preferences">
      <header><h2>Privacy & preferences</h2></header>
      <ContactSettings/>
      <InteractionSettings/>
    </section>
    <section className="account-settings-group" id="settings-security">
      <header><h2>Security</h2></header>
      <AccountSecurity/>
      <ChangePassword/>
    </section>
    <section className="account-settings-group" id="settings-verification">
      <header><h2>Verification</h2></header>
      <VerificationOverview/>
      <StudentVerificationPanel/>
      <KycPanel/>
    </section>
    {canStaff && <section className="account-settings-group" id="settings-staff">
      <header><h2>Staff tools</h2></header>
      <AdminConsole/>
      <StudentVerificationReview/>
      <KycReview/>
    </section>}
    <AccountClosureSettings user={user}/>
    <section className="panel account-settings-group" id="settings-account">
      <header><h2>Sign out</h2></header>
      <div className="account-settings-signout">
        <p>Sign out of this device. Your account and saved information will remain in place.</p>
        <button type="button" className="outline-button" onClick={onSignOut} disabled={busy}><LogOut size={16}/>{busy ? 'Signing out…' : 'Sign out'}</button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  </div>;
}

function AccountClosureSettings({ user }: { user: User }) {
  const [choice, setChoice] = useState<ClosureChoice>('deactivate');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [requestKey, setRequestKey] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchMyPrivacyRequests().then(items => { if (active) setRequests(items); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Account requests could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user.id, refresh]);

  const closureRequests = useMemo(() => requests.filter(item => item.request_type === 'deletion' && item.details?.startsWith('ACCOUNT_CLOSURE:')), [requests]);
  const pending = closureRequests.find(item => item.status === 'received' || item.status === 'reviewing');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || pending || !confirmed || reason.trim().length < 10) return;
    const action = choice === 'deactivate' ? 'DEACTIVATE' : 'PERMANENT_DELETE';
    const details = `ACCOUNT_CLOSURE:${action}\nReason: ${reason.trim()}`;
    const key = requestKey || crypto.randomUUID();
    setRequestKey(key); setBusy(true); setError(''); setMessage('');
    try {
      const result = await submitPrivacyRequest({requestType:'deletion',details},key);
      setReason(''); setConfirmed(false); setRequestKey('');
      setMessage(`Your ${choice === 'deactivate' ? 'deactivation' : 'deletion'} request was received for review on ${new Date(result.created_at).toLocaleString()}.`);
      setRefresh(value => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your account request could not be submitted. Please retry.');
    } finally { setBusy(false); }
  };

  const label = (status: PrivacyRequest['status']) => ({received:'Received',reviewing:'Under review',completed:'Completed',declined_with_reason:'Declined with reason'} as const)[status];

  return <section className="panel account-settings-group" id="settings-account-closure">
    <header><h2>Deactivate or delete account</h2></header>
    <p>Choose what you are requesting. Standard users, students and sellers all go through the same review before an account is closed.</p>
    <div className="launch-blocker-note"><ShieldCheck size={17}/><p>Submitting this request does not immediately deactivate or delete your account. A reviewer checks open conversations, service or seller activity, payouts, student or identity verification, reports and unresolved complaints first. Your account stays active until a decision is completed.</p></div>
    <form className="account-settings-closure" onSubmit={event => void submit(event)}>
      <div className="account-settings-choice" role="radiogroup" aria-label="Account closure request">
        <label><input type="radio" name="accountClosure" value="deactivate" checked={choice==='deactivate'} onChange={() => setChoice('deactivate')} disabled={busy || Boolean(pending)}/> Request deactivation</label>
        <label><input type="radio" name="accountClosure" value="delete" checked={choice==='delete'} onChange={() => setChoice('delete')} disabled={busy || Boolean(pending)}/> Request permanent deletion</label>
      </div>
      <label htmlFor="account-closure-reason">Why are you requesting this? <textarea id="account-closure-reason" rows={3} maxLength={1600} minLength={10} required value={reason} disabled={busy || Boolean(pending)} onChange={event => setReason(event.target.value)} placeholder="Briefly explain your request."/></label>
      <label className="closure-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={busy || Boolean(pending)}/> I understand this is a review request, not an immediate account closure. I will keep access while the review is pending.</label>
      <button type="submit" className="outline-button" disabled={busy || Boolean(pending) || !confirmed || reason.trim().length < 10}>{busy ? 'Submitting request…' : choice === 'deactivate' ? 'Submit deactivation request' : 'Submit deletion request'}</button>
    </form>
    {pending && <p className="account-profile-status" role="status">You already have an account-closure request marked {label(pending.status).toLowerCase()}. Wait for its review before submitting another request.</p>}
    {error && <p role="alert" className="account-profile-status">{error}</p>}
    {message && <p role="status" className="account-profile-status">{message}</p>}
    <div className="account-settings-closure-history">
      <h3>Your account-closure requests</h3>
      {loading ? <p role="status">Loading request history…</p>
        : closureRequests.length ? closureRequests.map(item => <article className="account-settings-closure-item" key={item.id}>
          <header><b>{item.details?.startsWith('ACCOUNT_CLOSURE:DEACTIVATE') ? 'Deactivation request' : 'Permanent deletion request'}</b><span className="status-label">{label(item.status)}</span></header>
          <small>Submitted {new Date(item.created_at).toLocaleString()}</small>
          {item.details && <p>{item.details.split('\n').filter(line => line.startsWith('Reason:')).join(' ')}</p>}
        </article>)
        : <p>No account-closure requests yet.</p>}
    </div>
    <button type="button" className="text-button" onClick={() => setRefresh(value => value + 1)} disabled={loading || busy}>Refresh requests</button>
  </section>;
}
