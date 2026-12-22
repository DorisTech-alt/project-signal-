import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  getKycSubmission,
  submitKycCorrection,
  uploadKycCorrection,
  type KycCorrectionDocument,
  type KycCorrectionDocumentType,
  type KycSubmissionResponse,
} from '../services/kycCorrectionApi';
import { setProtectedForRoute } from '../lib/screenshotProtection';

type Props = { onBack: () => void; onSubmitted: () => void };

const labels: Record<KycCorrectionDocumentType, string> = {
  portrait: 'Portrait photo',
  nin_evidence: 'National ID',
  state_evidence: 'State evidence',
  business_evidence: 'Trade or business evidence',
  work_sample: 'Workplace or work sample photo',
};

const actionLabels: Record<KycCorrectionDocumentType, 'Retake' | 'Replace'> = {
  portrait: 'Retake',
  nin_evidence: 'Replace',
  state_evidence: 'Replace',
  business_evidence: 'Replace',
  work_sample: 'Replace',
};

export default function KycCorrectionScreen({ onBack, onSubmitted }: Props) {
  const [submission, setSubmission] = useState<KycSubmissionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [protectionError, setProtectionError] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [uploading, setUploading] = useState<KycCorrectionDocumentType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadedPaths, setUploadedPaths] = useState<Partial<Record<KycCorrectionDocumentType, string>>>({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<KycCorrectionDocumentType, string>>>({});
  const [complete, setComplete] = useState(false);
  const inputs = useRef<Partial<Record<KycCorrectionDocumentType, HTMLInputElement | null>>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSubmission(await getKycSubmission());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't load your documents. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const protectAndLoad = useCallback(async () => {
    setProtectionError(false);
    try {
      await setProtectedForRoute('kyc-correction');
      await load();
    } catch {
      setLoading(false);
      setProtectionError(true);
    }
  }, [load]);

  useEffect(() => {
    const handleOffline = () => setOffline(true);
    const handleOnline = () => {
      setOffline(false);
      void protectAndLoad();
    };
    void protectAndLoad();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      void setProtectedForRoute('kyc').catch(() => {});
    };
  }, [protectAndLoad]);

  const documents = submission?.documents ?? [];
  const flagged = documents.filter(document => document.status === 'flagged');
  const accepted = documents.filter(document => document.status === 'accepted');
  const pending = documents.filter(document => document.status === 'pending');
  const ready = flagged.length > 0 && flagged.every(document => Boolean(uploadedPaths[document.document_type]));

  const replace = async (document: KycCorrectionDocument, file?: File) => {
    if (!file || !submission || offline || submitting || uploading) return;
    setUploading(document.document_type);
    setFileErrors(current => ({ ...current, [document.document_type]: '' }));
    try {
      const path = await uploadKycCorrection(submission.submission.id, document.document_type, file);
      setUploadedPaths(current => ({ ...current, [document.document_type]: path }));
    } catch (cause) {
      setFileErrors(current => ({
        ...current,
        [document.document_type]: cause instanceof Error ? cause.message : "Couldn't upload this photo. Try again.",
      }));
    } finally {
      setUploading(null);
    }
  };

  const sendCorrection = async () => {
    if (!submission || offline || submitting || !ready) return;
    setSubmitting(true);
    setError('');
    try {
      for (const document of flagged) {
        const path = uploadedPaths[document.document_type];
        if (!path) throw new Error('Replace each marked document before continuing.');
        await submitKycCorrection(submission.submission.id, document.document_type, path);
      }
      setComplete(true);
      window.dispatchEvent(new Event('signal:verification-updated'));
    } catch (cause) {
      await load();
      setError(cause instanceof Error ? cause.message : "Couldn't submit your correction. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!loading && !protectionError && submission?.submission.status === 'resubmission_requested' && flagged.length === 0) {
    return (
      <section className="kyc-correction" aria-labelledby="kyc-correction-title">
        <header className="kyc-correction-heading">
          <span className="kyc-correction-eyebrow">IDENTITY VERIFICATION</span>
          <h2 id="kyc-correction-title">Update your documents</h2>
        </header>
        <div className="kyc-correction-empty">
          <p>Nothing to update. Your request is with the reviewer.</p>
          <button type="button" className="outline-button" onClick={onBack}>Back</button>
        </div>
      </section>
    );
  }

  if (complete) {
    return (
      <section className="kyc-correction" aria-labelledby="kyc-correction-title">
        <header className="kyc-correction-heading">
          <span className="kyc-correction-eyebrow">IDENTITY VERIFICATION</span>
          <h2 id="kyc-correction-title">Update your documents</h2>
          <p>Replace only the items marked below.</p>
        </header>
        <div className="kyc-correction-success" role="status">
          <span className="kyc-correction-success-icon"><CheckCircle2 size={24} /></span>
          <h3>Your correction has been sent.</h3>
          <p>Your updated documents are with the review team.</p>
          <button type="button" className="primary-button" onClick={onSubmitted}>Back to verification</button>
        </div>
      </section>
    );
  }

  return (
    <section className="kyc-correction" aria-labelledby="kyc-correction-title">
      <button type="button" className="text-button kyc-correction-back" onClick={onBack}>
        <ArrowLeft size={15} /> Back to verification
      </button>
      <header className="kyc-correction-heading">
        <span className="kyc-correction-eyebrow">IDENTITY VERIFICATION</span>
        <h2 id="kyc-correction-title">Update your documents</h2>
        <p>Replace only the items marked below.</p>
      </header>

      {offline && (
        <div className="kyc-correction-offline" role="status">
          <span aria-hidden="true" />
          <p>You're offline. Documents can't be submitted right now.</p>
        </div>
      )}

      {loading ? (
        <div className="kyc-correction-loading" role="status" aria-label="Loading your documents" aria-busy="true">
          <span /><span /><span />
        </div>
      ) : protectionError ? (
        <div className="kyc-correction-error" role="alert">
          <p>Screen privacy couldn't be enabled. Your documents aren't shown here.</p>
          <button type="button" className="outline-button" onClick={() => void protectAndLoad()}>Try again</button>
        </div>
      ) : error && !submission ? (
        <div className="kyc-correction-error" role="alert">
          <p>{error}</p>
          <button type="button" className="outline-button" onClick={() => void protectAndLoad()}>Retry</button>
        </div>
      ) : (
        <>
          {flagged.length === 0 ? (
            <div className="kyc-correction-empty">
              <p>No documents need replacing.</p>
              <button type="button" className="outline-button" onClick={onBack}>Back to verification</button>
            </div>
          ) : (
            <div className="kyc-correction-list">
              {flagged.map(document => {
                const label = labels[document.document_type];
                const replaced = Boolean(uploadedPaths[document.document_type]);
                return (
                  <article className="kyc-correction-document" key={document.id}>
                    <div className="kyc-correction-document-copy">
                      <div className="kyc-correction-document-title">
                        <h3>{label}</h3>
                        <span className="kyc-correction-marked">Update needed</span>
                      </div>
                      <p className="kyc-correction-review-note">
                        {document.reviewer_note ?? submission?.submission.review_note ?? 'The review team requested an update.'}
                      </p>
                      <p className="kyc-correction-document-state">
                        {replaced ? 'Replacement ready' : uploading === document.document_type ? 'Uploading photo' : 'A new photo is needed'}
                      </p>
                    </div>
                    <input
                      ref={element => { inputs.current[document.document_type] = element; }}
                      className="kyc-correction-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture={document.document_type === 'portrait' ? 'user' : undefined}
                      aria-label={`Choose replacement for ${label}`}
                      disabled={offline || submitting || uploading !== null}
                      onChange={event => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = '';
                        void replace(document, file);
                      }}
                    />
                    <button
                      type="button"
                      className="outline-button kyc-correction-replace"
                      disabled={offline || submitting || uploading !== null}
                      onClick={() => inputs.current[document.document_type]?.click()}
                    >
                      {replaced ? 'Replace again' : actionLabels[document.document_type]}
                    </button>
                    {fileErrors[document.document_type] && (
                      <p className="kyc-correction-document-error" role="alert">{fileErrors[document.document_type]}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {accepted.length > 0 && (
            <section className="kyc-correction-preserved" aria-labelledby="kyc-correction-preserved-title">
              <h3 id="kyc-correction-preserved-title">Already verified</h3>
              {accepted.map(document => (
                <div className="kyc-correction-accepted" key={document.id}>
                  <span>{labels[document.document_type]}</span>
                  <span className="kyc-correction-verified"><ShieldCheck size={14} /> Verified</span>
                </div>
              ))}
            </section>
          )}

          {pending.length > 0 && (
            <section className="kyc-correction-preserved" aria-labelledby="kyc-correction-pending-title">
              <h3 id="kyc-correction-pending-title">Other documents</h3>
              {pending.map(document => (
                <div className="kyc-correction-accepted" key={document.id}>
                  <span>{labels[document.document_type]}</span>
                  <span className="kyc-correction-received">Received</span>
                </div>
              ))}
            </section>
          )}

          {flagged.length > 0 && (
            <button
              type="button"
              className="primary-button kyc-correction-submit"
              disabled={offline || submitting || uploading !== null || !ready}
              onClick={() => void sendCorrection()}
            >
              Submit correction
            </button>
          )}
        </>
      )}

      {error && submission && !loading && (
        <div className="kyc-correction-error" role="alert">
          <p>{error}</p>
          <button type="button" className="outline-button" onClick={() => void protectAndLoad()}>Retry</button>
        </div>
      )}
    </section>
  );
}
