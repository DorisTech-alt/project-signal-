import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, ArrowRight, Info } from 'lucide-react';
import { fetchMyPrivacyRequests, submitPrivacyRequest, type PrivacyRequest, type PrivacyRequestType } from '../services/privacyApi';

export default function PrivacyRequestsPanel({ backendConfigured, hasAccount, onRequireSignIn, initialRequestType = 'access' }: { backendConfigured: boolean; hasAccount: boolean; onRequireSignIn: () => void; initialRequestType?: PrivacyRequestType }) {
  const [requestType, setRequestType] = useState<PrivacyRequestType>(initialRequestType);
  const [requestDetails, setRequestDetails] = useState('');
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const requestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!backendConfigured || !hasAccount) {
      setRequests([]);
      setRequestsLoading(false);
      return () => { active = false; };
    }
    setRequestsLoading(true);
    void fetchMyPrivacyRequests().then((items) => {
      if (active) setRequests(items);
    }).catch((error) => {
      if (active) setRequestMessage(error instanceof Error ? error.message : 'Your privacy requests could not be loaded.');
    }).finally(() => { if (active) setRequestsLoading(false); });
    return () => { active = false; };
  }, [backendConfigured, hasAccount]);

  const handlePrivacyRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!backendConfigured) { setRequestMessage('Privacy requests are unavailable. Nothing has been submitted.'); return; }
    if (!hasAccount) { onRequireSignIn(); return; }
    const details = requestDetails.trim();
    const fingerprint = JSON.stringify({ requestType, details });
    if (!requestRef.current || requestRef.current.fingerprint !== fingerprint) {
      requestRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    setRequestBusy(true);
    setRequestMessage('');
    try {
      const result = await submitPrivacyRequest({ requestType, details }, requestRef.current.key);
      requestRef.current = null;
      setRequestDetails('');
      setRequestMessage(`Your ${result.request_type} request was recorded as received on ${new Date(result.created_at).toLocaleString()}. This creates a tracked request; it does not automatically export data, correct records or delete an account.`);
      try { setRequests(await fetchMyPrivacyRequests()); }
      catch { setRequestMessage((current) => `${current} The status list could not refresh, but we received your request.`); }
    } catch (error) {
      setRequestMessage(error instanceof Error ? error.message : 'The privacy request could not be completed. Retry without changing the form to avoid a duplicate.');
    } finally { setRequestBusy(false); }
  };

  const statusLabel = (status: PrivacyRequest['status']) => ({ received: 'Received', reviewing: 'Under review', completed: 'Completed', declined_with_reason: 'Declined with reason' } satisfies Record<PrivacyRequest['status'], string>)[status];
  return (
    <section className="panel privacy-request-panel">
      <div className="section-title-line"><div><div className="eyebrow">YOUR PRIVACY RIGHTS</div><h3>Submit a privacy request</h3><p className="section-intro">Request access, correction or deletion of your information.</p></div></div>
      {!backendConfigured ? <div className="launch-blocker-note"><Info size={16}/><p>Privacy requests are currently unavailable. Please try again later.</p></div>
        : !hasAccount ? <div className="launch-blocker-note"><Info size={16}/><p>Sign in to create or view your own privacy requests. <button type="button" className="text-button" onClick={onRequireSignIn}>Sign in</button></p></div>
        : <form className="privacy-request-form" onSubmit={(event) => void handlePrivacyRequest(event)}><div className="input-group"><label htmlFor="privacy-request-type">Request type</label><select id="privacy-request-type" value={requestType} onChange={(event) => { setRequestType(event.target.value as PrivacyRequestType); requestRef.current = null; }} disabled={requestBusy}><option value="access">Access my information</option><option value="correction">Correct my information</option><option value="deletion">Request deletion</option></select></div><div className="input-group"><label htmlFor="privacy-request-details">Additional details {requestType === 'correction' ? '(required)' : '(optional)'}</label><textarea id="privacy-request-details" rows={3} maxLength={2000} required={requestType === 'correction'} value={requestDetails} onChange={(event) => { setRequestDetails(event.target.value); requestRef.current = null; }} disabled={requestBusy} placeholder={requestType === 'correction' ? 'Describe what needs correcting.' : requestType === 'deletion' ? 'Optional context for the reviewer.' : 'Optional scope or date range.'} /><small>Avoid passwords, payment details or identity documents. Up to 2,000 characters.</small></div>{requestType === 'deletion' && <div className="launch-blocker-note"><Info size={16}/><p>This submits a deletion request; it does not automatically delete your account. A reviewer must act on it.</p></div>}<button className="primary-button" type="submit" disabled={requestBusy || (requestType === 'correction' && requestDetails.trim().length < 5)}>{requestBusy ? 'Submitting securely…' : 'Submit privacy request'} <ArrowRight size={15}/></button></form>}
      {requestMessage && <p className="auth-message" role="status">{requestMessage}</p>}
      {backendConfigured && hasAccount && <div className="privacy-request-history"><div className="section-title-line"><div><h3>Your recent requests</h3><p className="section-intro">Only visible to your account. Submission is not fulfilment.</p></div><button type="button" className="outline-button" onClick={() => { setRequestsLoading(true); void fetchMyPrivacyRequests().then(setRequests).catch((error) => setRequestMessage(error instanceof Error ? error.message : 'Your requests could not be refreshed.')).finally(() => setRequestsLoading(false)); }} disabled={requestsLoading}>{requestsLoading ? 'Refreshing…' : 'Refresh'} <Activity size={14}/></button></div>{requestsLoading ? <p className="report-helper" role="status">Loading your request history…</p> : requests.length === 0 ? <div className="empty-state compact-empty"><h3>No privacy requests yet</h3><p>Requests appear here once we receive them.</p></div> : <div className="privacy-request-list">{requests.map((request) => <article className="privacy-request-item" key={request.id}><div><b>{request.request_type === 'access' ? 'Access request' : request.request_type === 'correction' ? 'Correction request' : 'Deletion request'}</b><small>Submitted {new Date(request.created_at).toLocaleString()}</small></div><span className={`privacy-request-status status-${request.status}`}>{statusLabel(request.status)}</span>{request.details && <p>{request.details}</p>}</article>)}</div>}</div>}
    </section>
  );
}
