import { useEffect, useRef, useState, type FormEvent } from 'react';
import { productAction } from '../services/productApi';
import { isAndroidDevice } from '../lib/deviceNotifications';
import { kycAction, requestKycResubmission, type KycApplication, type KycDocument } from '../services/kycApi';
import { formatStatus } from '../lib/presentation';

const documentLabels: Record<string, string> = {
  portrait: 'Portrait photo',
  nin_evidence: 'National ID',
  state_evidence: 'State evidence',
  business_evidence: 'Trade or business evidence',
  work_sample: 'Workplace or work sample photo',
};

function documentLabel(document: KycDocument) {
  const type = document.document_type ?? document.kind;
  return documentLabels[type] ?? formatStatus(type);
}

function KycCorrectionRequest({
  submissionId,
  documents,
  disabled,
  onComplete,
}: {
  submissionId: string;
  documents: KycDocument[];
  disabled: boolean;
  onComplete: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const request = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = documents.filter(document => selected[document.id]);
    if (!chosen.length) {
      setError('Choose at least one document to update.');
      return;
    }
    for (const document of chosen) {
      const note = (notes[document.id] ?? '').trim();
      if (!note) {
        setError(`Add a note for ${documentLabel(document)}.`);
        return;
      }
      if (/\b(?:kyc\s+failed|ocr\s+mismatch|nin_evidence|state_evidence|business_evidence|work_sample|portrait)\b/i.test(note)) {
        setError('Use plain language the applicant can understand. Remove internal terms and codes.');
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      for (const document of chosen) {
        await requestKycResubmission(
          submissionId,
          document.document_type ?? document.kind,
          notes[document.id].trim(),
        );
      }
      await onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="kyc-review-correction" aria-labelledby={`correction-title-${submissionId}`}>
      <h4 id={`correction-title-${submissionId}`}>Request a document update</h4>
      <p>Select only the documents the applicant needs to replace. Each note is shown to the applicant.</p>
      <form onSubmit={event => void request(event)}>
        <div className="kyc-review-correction-list">
          {documents.map(document => {
            const label = documentLabel(document);
            const type = document.document_type ?? document.kind;
            const accepted = document.status === 'accepted';
            const unavailable = !document.received_at || Boolean(document.purged_at);
            return (
              <div className="kyc-review-correction-item" key={document.id}>
                <label className="kyc-review-correction-choice">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[document.id])}
                    disabled={disabled || busy || accepted || unavailable}
                    onChange={event => { const checked = event.currentTarget.checked; setSelected(current => ({ ...current, [document.id]: checked })); }}
                  />
                  <span>
                    <strong>{label}</strong>
                    <small>{accepted ? 'Already accepted — this document will not be changed.' : unavailable ? 'This document is unavailable for review.' : document.status === 'flagged' ? 'Already marked for an update' : 'Mark for an update'}</small>
                  </span>
                </label>
                {selected[document.id] && !accepted && (
                  <label className="kyc-review-correction-note">
                    Note for applicant
                    <textarea
                      value={notes[document.id] ?? ''}
                      onChange={event => { const value = event.currentTarget.value; setNotes(current => ({ ...current, [document.id]: value })); }}
                      minLength={1}
                      maxLength={1000}
                      required
                      placeholder="Explain what needs to be clearer or corrected."
                      disabled={disabled || busy}
                    />
                  </label>
                )}
                <span className="kyc-review-correction-type" aria-hidden="true">{formatStatus(type)}</span>
              </div>
            );
          })}
        </div>
        {error && <p className="kyc-review-correction-error" role="alert">{error}</p>}
        <button type="submit" className="primary-button" disabled={disabled || busy || documents.every(document => document.status === 'accepted' || !document.received_at || Boolean(document.purged_at))}>
          {busy ? 'Requesting…' : 'Request resubmission'}
        </button>
      </form>
    </section>
  );
}

export default function KycReview() {
  const [failed, setFailed] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [items, setItems] = useState<KycApplication[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState('');
  const timer = useRef<number>();
  const previewRevision = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);

  const hidePreview = () => {
    previewRevision.current++;
    window.clearTimeout(timer.current);
    setPreview('');
  };

  const load = async () => {
    setBusy(true);
    setFailed(false);
    hidePreview();
    setMessage('');
    try {
      const access = await productAction<{ data: { roles: string[]; aal: string } }>({ action: 'get_account_access' });
      const can = access.data.aal === 'aal2' && access.data.roles.some(role => ['admin', 'support'].includes(role));
      setAllowed(can);
      if (can) {
        const data = await kycAction<KycApplication[]>({ action: 'queue' });
        if (!Array.isArray(data)) throw new Error('Invalid verification queue');
        setItems(data);
      } else {
        setItems([]);
      }
    } catch {
      setFailed(true);
      setItems([]);
      setMessage('The verification queue could not be loaded.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
    const hide = () => { if (document.hidden) hidePreview(); };
    const refresh = () => { void load(); };
    window.addEventListener('signal:security-updated', refresh);
    document.addEventListener('visibilitychange', hide);
    return () => {
      previewRevision.current++;
      window.clearTimeout(timer.current);
      window.removeEventListener('signal:security-updated', refresh);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  const view = async (id: string) => {
    const reason = window.prompt('Reason for accessing this private document (no NIN or document contents):');
    if (!reason) return;
    setBusy(true);
    hidePreview();
    const stamp = previewRevision.current;
    try {
      const data = await kycAction<{ url: string }>({ action: 'read_document', documentId: id, reason });
      if (stamp !== previewRevision.current || document.hidden) return;
      if (typeof data?.url !== 'string' || !data.url) throw new Error('Document access failed.');
      setPreview(data.url);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(hidePreview, 60000);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Document access failed.');
    } finally {
      setBusy(false);
    }
  };

  const review = async (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    hidePreview();
    setMessage('');
    try {
      await kycAction({
        action: 'review',
        applicationId: id,
        ...values,
        independentlyChecked: values.independentlyChecked === 'on',
      });
      await load();
      setMessage('Verification decision recorded.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Review failed.');
    } finally {
      setBusy(false);
    }
  };

  const correctionComplete = async () => {
    await load();
    setMessage('Resubmission requested.');
  };

  useEffect(() => {
    if (preview && !dialog.current?.open) dialog.current?.showModal();
    if (!preview && dialog.current?.open) dialog.current.close();
  }, [preview]);

  if (isAndroidDevice() || !allowed) return null;

  return (
    <section className="panel product-workspace-panel">
      <h3>Identity review queue</h3>
      <button type="button" className="outline-button" disabled={busy} onClick={() => void load()}>Refresh identity queue</button>
      {!busy && !failed && items.length === 0 && <p>No applications awaiting review.</p>}
      {items.map(application => (
        <article className="product-data-card" key={application.id}>
          <h4>{application.full_name}</h4>
          <p>Declared date of birth: {application.date_of_birth ?? 'Not retained'}</p>
          <p>{formatStatus(application.status)} · {application.occupation} · {application.state_name} ({application.state_claim}) · {application.lga}</p>
          <div className="product-data-meta">
            {application.documents.map(document => (
              <button
                type="button"
                key={document.id}
                className="outline-button"
                disabled={busy || Boolean(document.purged_at) || !document.received_at}
                onClick={() => void view(document.id)}
              >
                View {formatStatus(document.kind)}
              </button>
            ))}
          </div>
          {application.submission_id && (
            <KycCorrectionRequest
              submissionId={application.submission_id}
              documents={application.documents}
              disabled={busy}
              onComplete={correctionComplete}
            />
          )}
          <form className="product-workspace-form" onSubmit={event => void review(event, application.id)}>
            <label>
              Verification decision
              <select aria-label="Verification decision" name="decision" required>
                {application.status !== 'approved' && <>
                  <option value="under_review">Begin review</option>
                  <option value="approved">Approve independently checked evidence</option>
                </>}
                <option value="rejected">Reject / revoke</option>
              </select>
            </label>
            <label>Decision reason<textarea name="reason" required minLength={10} maxLength={1000} /></label>
            <label>Identity verification case reference<input name="identityReference" minLength={8} maxLength={240} /></label>
            <label>State evidence verification reference<input name="stateReference" minLength={8} maxLength={240} /></label>
            {application.category !== 'individual' && <label>Business / trade verification reference<input name="businessReference" minLength={8} maxLength={240} /></label>}
            <label className="kyc-consent">
              <input type="checkbox" name="independentlyChecked" />
              I independently checked identity, adult eligibility, the state claim and any required business evidence. Approval requires references above.
            </label>
            <button className="primary-button" disabled={busy}>Save verification decision</button>
          </form>
        </article>
      ))}
      <dialog ref={dialog} className="kyc-preview" aria-label="Private verification document" onCancel={hidePreview}>
        <button type="button" className="outline-button" onClick={hidePreview}>Close private document</button>
        <p>Audited access · closes automatically after one minute</p>
        {preview && <img src={preview} alt="Private evidence for the selected verification application" referrerPolicy="no-referrer" />}
      </dialog>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
