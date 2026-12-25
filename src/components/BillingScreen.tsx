import { useEffect, useRef, useState } from 'react';
import { Check, Info, WifiOff } from 'lucide-react';
import { fetchBillingStatus, normalizeBillingStatus, type BillingStatus, type BillingTier } from '../services/productApi';
import { getPlayBillingAdapter, PLAY_STORE_SUBSCRIPTIONS_URL, type BillingInterval } from '../lib/playBilling';
import EarlyAccessPanel from './EarlyAccessPanel';
import '../styles/billing.css';

const BILLING_CACHE_KEY = 'signal:billing:status:v1';
const billingAdapter = getPlayBillingAdapter();

type PlanDefinition = { tier: BillingTier; name: string; features: string[] };

const plans: PlanDefinition[] = [
  {
    tier: 'free',
    name: 'Basic',
    features: [
      'Student and regular access',
      'Communities and groups',
      'Needs and proposals',
      'Direct messaging',
    ],
  },
  {
    tier: 'plus',
    name: 'Plus',
    features: [
      'Higher needs and proposal limits',
      'Post boosts',
      'Saved searches',
      'Early After School and Career alerts',
      'Priority DM requests',
    ],
  },
  {
    tier: 'premium',
    name: 'Premium',
    features: [
      'Provider tools and priority support',
      'Unlimited listings (fair use)',
      'Verified business badge',
      'Labelled Featured placement',
      'Basic analytics',
      'Recruiter and candidate search',
    ],
  },
];

const tierLabels: Record<BillingTier, string> = { free: 'Basic Free', plus: 'Plus', premium: 'Premium' };

function readCachedStatus(): BillingStatus | null {
  try {
    const raw = localStorage.getItem(BILLING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { status?: unknown };
    const source = parsed?.status;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
    const candidate = source as Record<string, unknown>;
    if (candidate.tier !== 'free' && candidate.tier !== 'plus' && candidate.tier !== 'premium') return null;
    return normalizeBillingStatus(source);
  } catch {
    return null;
  }
}

function writeCachedStatus(status: BillingStatus) {
  try {
    localStorage.setItem(BILLING_CACHE_KEY, JSON.stringify({ status, saved_at: new Date().toISOString() }));
  } catch {
    // Storage can be unavailable in private or restricted WebViews.
  }
}

function formatDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function statusBadge(status: BillingStatus) {
  if (status.status === 'active' && status.tier !== 'free') return 'Active';
  if (status.status === 'expired') return 'Expired';
  if (status.status === 'revoked') return 'Inactive';
  return '';
}

function planMeta(status: BillingStatus) {
  const ending = formatDate(status.ends_at);
  if (status.status === 'active' && status.tier !== 'free') return ending ? `Active until ${ending}` : 'Active';
  if (status.status === 'expired') return ending ? `Expired ${ending}` : 'Expired';
  if (status.status === 'revoked') return 'Inactive';
  return 'Core access at no cost.';
}

function priceLabel(tier: BillingTier, interval: BillingInterval) {
  if (tier === 'free') return 'Free';
  return billingAdapter?.priceLabel(tier, interval) ?? '₦ —';
}

function periodLabel(tier: BillingTier, interval: BillingInterval) {
  if (tier === 'free') return 'No cost';
  if (!billingAdapter) return interval === 'monthly' ? 'Price pending · monthly' : 'Price pending · yearly';
  return interval === 'monthly' ? 'Billed monthly' : 'Billed yearly';
}

function actionLabel(tier: BillingTier, currentTier: BillingTier | null) {
  if (currentTier === tier) return 'Current plan';
  if (tier === 'free') return currentTier ? 'Switch via Play Store' : 'Free plan';
  if (tier === 'plus') return currentTier === 'free' || !currentTier ? 'Upgrade to Plus' : 'Manage via Play Store';
  return currentTier === 'premium' ? 'Current plan' : 'Upgrade to Premium';
}

export default function BillingScreen() {
  const initialCache = useRef<BillingStatus | null>(readCachedStatus());
  const [status, setStatus] = useState<BillingStatus | null>(initialCache.current);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [interval, setInterval] = useState<BillingInterval>('monthly');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const requestId = useRef(0);

  const load = async (quiet = false) => {
    const id = ++requestId.current;
    if (!quiet) setLoading(true);
    setError('');
    try {
      const next = await fetchBillingStatus();
      if (id !== requestId.current) return;
      setStatus(next);
      writeCachedStatus(next);
      setRefreshFailed(false);
    } catch {
      if (id !== requestId.current) return;
      const cached = readCachedStatus();
      if (cached) {
        setStatus(cached);
        setRefreshFailed(true);
      } else {
        setError("Couldn't load your plan. Try again.");
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load(Boolean(initialCache.current));
    return () => { requestId.current++; };
  }, []);

  useEffect(() => {
    const onConnectivityChange = () => {
      const online = typeof navigator === 'undefined' || navigator.onLine;
      setOffline(!online);
      if (online) void load(true);
    };
    window.addEventListener('online', onConnectivityChange);
    window.addEventListener('offline', onConnectivityChange);
    return () => {
      window.removeEventListener('online', onConnectivityChange);
      window.removeEventListener('offline', onConnectivityChange);
    };
  }, []);

  const choosePlan = async (tier: BillingTier) => {
    if (!billingAdapter || tier === 'free') return;
    setActionError('');
    try {
      await billingAdapter.purchase(tier, interval);
      await load(true);
    } catch {
      setActionError("Couldn't start the purchase. Try again.");
    }
  };

  const restorePurchases = async () => {
    if (!billingAdapter || restoreBusy) return;
    setRestoreBusy(true);
    setActionError('');
    try {
      await billingAdapter.restorePurchases();
      await load(true);
    } catch {
      setActionError("Couldn't restore purchases. Try again.");
    } finally {
      setRestoreBusy(false);
    }
  };

  const showSkeleton = loading && !status;

  return (
    <div className="billing-page">
      {offline && (
        <div className="billing-banner billing-offline-banner" role="status">
          <WifiOff size={17} aria-hidden="true" />
          <div className="billing-banner-copy">
            <span>{status ? "You're offline. Showing your last saved plan." : "You're offline. Connect to check your plan."}</span>
            {status && <button type="button" className="billing-inline-action" disabled={loading} onClick={() => void load()}>Try again</button>}
          </div>
        </div>
      )}
      {!offline && refreshFailed && status && (
        <div className="billing-banner billing-error-banner" role="alert">
          <Info size={17} aria-hidden="true" />
          <div className="billing-banner-copy">
            <span>Couldn't refresh your plan. Showing your last saved plan.</span>
            <button type="button" className="billing-inline-action" disabled={loading} onClick={() => void load()}>Try again</button>
          </div>
        </div>
      )}
      {!billingAdapter && (
        <div className="billing-pending-banner" role="status">
          <Info size={17} aria-hidden="true" />
          <p>Payment setup in progress. Purchases are not active yet.</p>
        </div>
      )}

      <section className="billing-card billing-current-card" aria-labelledby="billing-your-plan-title">
        <div className="billing-current-top">
          <div>
            <h3 id="billing-your-plan-title">Your plan</h3>
            {showSkeleton
              ? <span className="billing-skeleton billing-skeleton-title" aria-hidden="true" />
              : status && <strong className="billing-current-tier">{tierLabels[status.tier]}</strong>}
          </div>
          {status && statusBadge(status) && (
            <span className={`billing-status-pill billing-status-${status.status}`}>{statusBadge(status)}</span>
          )}
        </div>

        {showSkeleton ? (
          <div className="billing-skeleton-group" role="status" aria-label="Loading your plan">
            <span className="billing-skeleton billing-skeleton-line" aria-hidden="true" />
            <span className="billing-skeleton billing-skeleton-line short" aria-hidden="true" />
          </div>
        ) : status ? (
          <p className="billing-plan-meta">{planMeta(status)}</p>
        ) : (
          <div className="billing-inline-error" role="alert">
            <span>{error || "Couldn't load your plan. Try again."}</span>
            <span className="billing-inline-actions">
              <button type="button" className="billing-inline-action" disabled={loading} onClick={() => void load()}>Try again</button>
            </span>
          </div>
        )}

        {actionError && <p className="billing-action-error" role="alert">{actionError}</p>}

        <div className="billing-current-actions">
          <a className="billing-manage-link" href={PLAY_STORE_SUBSCRIPTIONS_URL} target="_blank" rel="noopener noreferrer">
            Manage on Google Play
          </a>
          <button type="button" className="billing-restore-button" disabled={!billingAdapter || loading || restoreBusy} onClick={() => void restorePurchases()}>
            {restoreBusy ? 'Restoring…' : 'Restore purchases'}
          </button>
        </div>
      </section>

      <div className="billing-interval" role="group" aria-label="Billing period">
        <button type="button" aria-pressed={interval === 'monthly'} onClick={() => setInterval('monthly')}>Monthly</button>
        <button type="button" aria-pressed={interval === 'yearly'} onClick={() => setInterval('yearly')}>Yearly</button>
      </div>

      {showSkeleton ? (
        <div className="billing-tier-list" role="status" aria-label="Loading plans">
          {plans.map(plan => (
            <div className="billing-tier-card billing-skeleton-card" key={plan.tier} aria-hidden="true">
              <span className="billing-skeleton billing-skeleton-title" />
              <span className="billing-skeleton billing-skeleton-line" />
              <span className="billing-skeleton billing-skeleton-line short" />
            </div>
          ))}
        </div>
      ) : (
        <section className="billing-tier-list" aria-label="Plans">
          {plans.map(plan => {
            const current = status?.tier === plan.tier;
            const label = actionLabel(plan.tier, status?.tier ?? null);
            const disabled = current || !billingAdapter || loading || !status;
            return (
              <article className={`billing-tier-card${current ? ' is-current' : ''}`} key={plan.tier} aria-labelledby={`billing-plan-${plan.tier}`}>
                <div className="billing-tier-head">
                  <div className="billing-tier-title">
                    <h3 id={`billing-plan-${plan.tier}`}>{plan.name}</h3>
                    {current && <span className="billing-current-tag">Current</span>}
                  </div>
                  <div className="billing-tier-price-block">
                    <strong className="billing-tier-price">{priceLabel(plan.tier, interval)}</strong>
                    <small className="billing-tier-period">{periodLabel(plan.tier, interval)}</small>
                  </div>
                </div>
                <ul className="billing-tier-features">
                  {plan.features.map(feature => (
                    <li key={feature}>
                      <Check size={14} aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="primary-button billing-tier-cta"
                  disabled={disabled}
                  onClick={() => void choosePlan(plan.tier)}
                >
                  {label}
                </button>
              </article>
            );
          })}
        </section>
      )}

      <EarlyAccessPanel />
    </div>
  );
}
