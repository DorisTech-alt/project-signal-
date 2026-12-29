import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import KycPanel from './KycPanel';
import KycCorrectionScreen from './KycCorrectionScreen';
import { kycAction, type KycApplication } from '../services/kycApi';
import { setProtectedForRoute } from '../lib/screenshotProtection';
import type { VerificationIntent } from '../lib/accountRouting';

type EntryState = 'not_started' | 'in_review' | 'approved' | 'needs_correction' | 'rejected' | 'expired' | 'withdrawn';
type StateContent = { label: string; title: string; instruction: string; action?: string };

const stateContent: Record<EntryState, StateContent> = {
  not_started: { label: 'Not started', title: 'Verify your identity', instruction: 'Have your identity evidence ready before you start.', action: 'Start' },
  in_review: { label: 'In review', title: "We're reviewing your documents.", instruction: "We'll show the decision here when it's ready." },
  approved: { label: 'Approved', title: 'Your identity has been verified.', instruction: 'Your identity checks are complete.' },
  needs_correction: { label: 'Needs correction', title: 'We need a clearer photo.', instruction: 'Replace only the documents marked for an update.', action: 'Update documents' },
  rejected: { label: 'Rejected', title: "We couldn't verify your documents.", instruction: "You can start a new application if you're still eligible.", action: 'Try again' },
  expired: { label: 'Expired', title: 'Your verification expired.', instruction: 'Start a new application to continue.', action: 'Verify again' },
  withdrawn: { label: 'Withdrawn', title: 'You withdrew this verification.', instruction: 'You can start again when you are ready.', action: 'Start again' },
};

function getEntryState(application: KycApplication | null): EntryState {
  if (!application || application.status === 'draft') return 'not_started';
  switch (application.status) {
    case 'submitted':
    case 'under_review': return 'in_review';
    case 'approved': return 'approved';
    case 'changes_requested': return 'needs_correction';
    case 'rejected': return 'rejected';
    case 'expired': return 'expired';
    case 'withdrawn': return 'withdrawn';
    default: throw new Error('Unsupported verification state');
  }
}

function formatVerifiedDate(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export default function KycEntryScreen({ verificationIntent = null }: { verificationIntent?: VerificationIntent | null }) {
  const [applications, setApplications] = useState<KycApplication[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [showCorrection, setShowCorrection] = useState(false);
  const mounted = useRef(false);
  const autoOpenedIntent = useRef('');
  const intentKey = verificationIntent
    ? JSON.stringify([
      verificationIntent.mode,
      verificationIntent.category,
      verificationIntent.occupation ?? '',
      verificationIntent.communityId ?? '',
      verificationIntent.communityName ?? '',
    ])
    : '';

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await kycAction<KycApplication[]>({ action: 'mine' });
      if (!Array.isArray(data)) throw new Error('Invalid verification response');
      if (!mounted.current) return;
      const ordered = [...data].sort((a, b) => {
        const aDate = Date.parse(a.created_at ?? a.submitted_at ?? '') || 0;
        const bDate = Date.parse(b.created_at ?? b.submitted_at ?? '') || 0;
        return bDate - aDate;
      });
      if (ordered.length) getEntryState(ordered[0]);
      setApplications(ordered);
    } catch {
      if (mounted.current) setError(true);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void setProtectedForRoute('kyc').catch(() => {});
    const updateConnection = () => {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      setOffline(isOffline);
      if (!isOffline) void load();
    };
    const updateAfterVerification = () => void load();
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    window.addEventListener('signal:verification-updated', updateAfterVerification);
    void load();
    return () => {
      mounted.current = false;
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      window.removeEventListener('signal:verification-updated', updateAfterVerification);
      void setProtectedForRoute(null).catch(() => {});
    };
  }, [load]);

  useEffect(() => {
    if (!verificationIntent || !intentKey || loading || applications === null) return;
    if (autoOpenedIntent.current === intentKey) return;
    try {
      if (getEntryState(applications[0] ?? null) !== 'not_started') return;
    } catch {
      return;
    }
    autoOpenedIntent.current = intentKey;
    setShowWorkspace(true);
  }, [verificationIntent, intentKey, loading, applications]);

  const current = applications?.[0] ?? null;
  let state: EntryState | null = applications === null ? null : 'not_started';
  let content: StateContent | null = applications === null ? null : stateContent.not_started;
  if (applications !== null && current) {
    try {
      state = getEntryState(current);
      content = stateContent[state];
    } catch {
      state = null;
      content = null;
    }
  }
  const verifiedDate = state === 'approved' ? formatVerifiedDate(current?.reviewed_at) : null;

  const handleAction = () => {
    if (offline || error || !content?.action || !state) return;
    if (state === 'needs_correction') {
      setShowCorrection(true);
      return;
    }
    setShowWorkspace(true);
  };

  if (showCorrection) {
    return (
      <KycCorrectionScreen
        onBack={() => setShowCorrection(false)}
        onSubmitted={() => {
          setShowCorrection(false);
          void load();
        }}
      />
    );
  }

  if (showWorkspace) {
    return (
      <div className="kyc-entry-workspace">
        <button type="button" className="text-button kyc-entry-back" onClick={() => { setShowWorkspace(false); void load(); }}>
          <ArrowLeft size={15} /> Back to verification
        </button>
        <KycPanel
          initialCategory={verificationIntent?.category ?? (verificationIntent?.mode === 'work' ? 'artisan' : 'individual')}
          initialOccupation={verificationIntent?.occupation ?? ''}
        />
      </div>
    );
  }

  return (
    <section className="kyc-entry" aria-labelledby="kyc-entry-title">
      <header className="kyc-entry-heading">
        <span className="eyebrow">ACCOUNT VERIFICATION</span>
        <h2 id="kyc-entry-title">Identity verification</h2>
        <p>Check your identity verification and continue when you're ready.</p>
      </header>
      {offline && (
        <div className="kyc-entry-offline" role="status">
          <span className="kyc-entry-status-dot" aria-hidden="true" />
          <p>You're offline. Documents can't be submitted right now.</p>
        </div>
      )}
      {loading ? (
        <div className="kyc-entry-status-card kyc-entry-skeleton" role="status" aria-label="Loading verification status" aria-busy="true">
          <span className="kyc-entry-skeleton-line kyc-entry-skeleton-label" />
          <span className="kyc-entry-skeleton-line kyc-entry-skeleton-title" />
          <span className="kyc-entry-skeleton-line kyc-entry-skeleton-copy" />
          <span className="kyc-entry-skeleton-line kyc-entry-skeleton-action" />
        </div>
      ) : content ? (
        <section className="kyc-entry-status-card" aria-labelledby="kyc-entry-status-title">
          <div className="kyc-entry-status-top">
            <span className={`kyc-entry-state kyc-entry-state-${state}`}>{state === 'approved' ? <><CheckCircle2 size={14} /> Verified</> : content.label}</span>
            {state === 'approved' && <ShieldCheck size={20} aria-hidden="true" />}
          </div>
          {state === 'approved' ? (
            <div className="kyc-entry-approved">
              <h3 id="kyc-entry-status-title">Verified</h3>
              {verifiedDate && <time dateTime={current?.reviewed_at ?? undefined}>Verified on {verifiedDate}</time>}
            </div>
          ) : <h3 id="kyc-entry-status-title">{content.title}</h3>}
          <p className="kyc-entry-instruction">{content.instruction}</p>
          {state === 'needs_correction' && current?.decision_reason && (
            <div className="kyc-entry-review-note">
              <span>Review note</span>
              <p>{current.decision_reason}</p>
            </div>
          )}
          {content.action && (
            <div className="kyc-entry-action">
              <button type="button" className="primary-button" disabled={offline || error} onClick={handleAction}>{content.action}</button>
              {offline && <small>Connect to the internet to continue.</small>}
              {error && <small>Check your connection before continuing.</small>}
            </div>
          )}
        </section>
      ) : null}
      {error && (
        <section className="kyc-entry-error" role="alert">
          <p>We couldn't load your verification details. Check your connection and try again.</p>
          <button type="button" className="outline-button" onClick={() => void load()}>Retry</button>
        </section>
      )}
      <details className="kyc-entry-why">
        <summary>Why we ask</summary>
        <p>We use identity evidence to check identity, adult eligibility and any state or business claim.</p>
        <p>Your documents stay private, and reviewer access is audited.</p>
      </details>
    </section>
  );
}
