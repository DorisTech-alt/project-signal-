import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BadgeCheck, Check, WifiOff } from 'lucide-react';
import {
  EarlyAccessError,
  fetchMyEarlyAccessStatus,
  inviteCodeError,
  normalizeInviteCode,
  redeemEarlyAccess,
  type EarlyAccessStatus,
} from '../services/earlyAccessApi';
import EarlySupporterBadge from './EarlySupporterBadge';

function formatDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function privilegeItems(status: EarlyAccessStatus): string[] {
  const items: string[] = [];
  if (status.isEarlySupporter) items.push('Early Supporter badge on your profile');
  if (status.priorityVerification) items.push('Priority verification queue');
  const trialActive = status.privileges.includes('plus_trial_days')
    || Boolean(status.plusTrialUntil && Date.parse(status.plusTrialUntil) > Date.now());
  if (trialActive) {
    const date = formatDate(status.plusTrialUntil);
    items.push(date ? `Plus trial access until ${date}` : 'Plus trial access');
  }
  if (status.boostCredits > 0) {
    items.push(`${status.boostCredits} boost credit${status.boostCredits === 1 ? '' : 's'}`);
  }
  return items;
}

export default function EarlyAccessPanel() {
  const [status, setStatus] = useState<EarlyAccessStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [code, setCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [redeemMessage, setRedeemMessage] = useState('');
  const mounted = useRef(true);
  const requestId = useRef(0);

  const loadStatus = async (quiet = false) => {
    const id = ++requestId.current;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOffline(true);
      setLoading(false);
      setLoadError("You're offline. Connect to check your early access status.");
      return;
    }
    if (!quiet) setLoading(true);
    setLoadError('');
    try {
      const next = await fetchMyEarlyAccessStatus();
      if (!mounted.current || id !== requestId.current) return;
      setStatus(next);
      setOffline(false);
    } catch (cause) {
      if (!mounted.current || id !== requestId.current) return;
      if (cause instanceof EarlyAccessError && cause.code === 'offline') {
        setOffline(true);
        setLoadError("You're offline. Connect to check your early access status.");
      } else {
        setLoadError(cause instanceof Error ? cause.message : "Couldn't load your early access status. Check your connection and try again.");
      }
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    void loadStatus();
    const refresh = () => { if (mounted.current) void loadStatus(true); };
    const updateConnection = () => {
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      setOffline(!online);
      if (online) void loadStatus(true);
    };
    window.addEventListener('signal:early-access-updated', refresh);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      mounted.current = false;
      requestId.current += 1;
      window.removeEventListener('signal:early-access-updated', refresh);
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  const submitInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (redeemBusy) return;
    setRedeemMessage('');
    const invalid = inviteCodeError(code);
    if (invalid) {
      setRedeemError(invalid);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOffline(true);
      setRedeemError("You're offline. Connect to the internet to redeem an invite code.");
      return;
    }
    setRedeemBusy(true);
    setRedeemError('');
    try {
      const result = await redeemEarlyAccess(normalizeInviteCode(code));
      if (!mounted.current) return;
      setStatus(result);
      setCode('');
      setOffline(false);
      setRedeemMessage('Invite code redeemed. Your Early Access perks are now on your account.');
      window.dispatchEvent(new Event('signal:early-access-updated'));
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof EarlyAccessError && cause.code === 'offline') setOffline(true);
      setRedeemError(cause instanceof EarlyAccessError ? cause.message : "We couldn't redeem that invite code. Check the code and try again.");
    } finally {
      if (mounted.current) setRedeemBusy(false);
    }
  };

  const privileges = status ? privilegeItems(status) : [];

  return (
    <section className="early-access-panel" aria-labelledby="early-access-title" aria-busy={loading || redeemBusy}>
      <div className="early-access-head">
        <div>
          <h3 id="early-access-title">Early Access</h3>
          <p className="early-access-copy">Redeem an invite code or view early-user perks saved to your account.</p>
        </div>
      </div>

      {offline && (
        <div className="early-access-notice early-access-offline" role="status">
          <span><WifiOff size={15} aria-hidden="true" />You're offline. Reconnect to check or redeem an invite code.</span>
        </div>
      )}

      {loading && !status && !offline && (
        <div className="early-access-loading" role="status">
          <span>Checking your early access status…</span>
          <span className="early-access-skeleton" aria-hidden="true" />
          <span className="early-access-skeleton short" aria-hidden="true" />
        </div>
      )}

      {!offline && !loading && loadError && (
        <div className="early-access-status-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="early-access-secondary-button" disabled={loading} onClick={() => void loadStatus()}>
            Check again
          </button>
        </div>
      )}

      {!status && offline && (
        <p className="early-access-help">Your early access status will appear after you reconnect.</p>
      )}

      {status && (
        <div className="early-access-summary">
          <div className="early-access-identity">
            {status.isEarlySupporter ? (
              <>
                <EarlySupporterBadge />
                <strong>Your badge is saved to your account.</strong>
              </>
            ) : (
              <strong>No Early Supporter badge yet.</strong>
            )}
          </div>
          {privileges.length > 0 ? (
            <ul className="early-access-privileges" aria-label="Your early access privileges">
              {privileges.map((item) => (
                <li key={item}><Check size={14} aria-hidden="true" /><span>{item}</span></li>
              ))}
            </ul>
          ) : (
            <p className="early-access-empty">No early access privileges are active on this account yet.</p>
          )}
          <p className="early-access-perk-note">
            When you join with an invite code, your account can receive an Early Supporter thank-you package: Early Supporter badge on your profile, Priority verification, Optional Plus trial days, Limited boost credits. These are thank-you extras—not a guaranteed paid product, payout, or investment. Perks are added automatically to your account once your invite code is redeemed.
          </p>
          {status.isEarlySupporter && (
            <p className="early-access-help">
              <BadgeCheck size={13} aria-hidden="true" /> Look for your Early Supporter badge on your profile.
            </p>
          )}
        </div>
      )}

      <div className="early-access-redeem">
        <h4>Redeem an invite code</h4>
        <form className="early-access-form" onSubmit={event => void submitInvite(event)} noValidate>
          <div className="early-access-field">
            <label htmlFor="early-access-invite-code">Invite code</label>
            <div className="early-access-input-row">
              <input
                id="early-access-invite-code"
                name="inviteCode"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={40}
                placeholder="SIGNAL-XXXXXXXX"
                value={code}
                disabled={redeemBusy}
                aria-invalid={redeemError ? true : undefined}
                aria-describedby="early-access-invite-help"
                onChange={event => {
                  setCode(event.currentTarget.value);
                  if (redeemError) setRedeemError('');
                  if (redeemMessage) setRedeemMessage('');
                }}
              />
              <button type="submit" className="primary-button early-access-submit" disabled={redeemBusy || code.trim().length === 0}>
                {redeemBusy ? <><span className="early-access-spinner" aria-hidden="true" /> Redeeming…</> : 'Redeem code'}
              </button>
            </div>
          </div>
          <small id="early-access-invite-help" className="early-access-help">
            Enter the code from your Early Access invite. Codes are 6 to 40 characters. Matching email grants apply automatically when you sign in.
          </small>
        </form>
        {redeemError && <p className="early-access-feedback error" role="alert">{redeemError}</p>}
        {redeemMessage && <p className="early-access-feedback" role="status">{redeemMessage}</p>}
      </div>
    </section>
  );
}
