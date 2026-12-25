import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Loader2, LockKeyhole, WifiOff } from 'lucide-react';
import {
  buildWaitlistPayload, emptyWaitlistValues, joinEarlyAccessWaitlist, validateWaitlistValues, WaitlistError,
  WAITLIST_COUNTRIES, WAITLIST_ROLES,
  type WaitlistField, type WaitlistFieldErrors, type WaitlistFormValues,
} from '../waitlistClient';

type FormState = 'idle' | 'sending' | 'error' | 'joined' | 'duplicate';

const fieldIds: Record<WaitlistField, string> = {
  email: 'waitlist-email',
  name: 'waitlist-name',
  roleIntent: 'waitlist-role',
  state: 'waitlist-state',
  country: 'waitlist-country',
  referralCode: 'waitlist-referral',
  consent: 'waitlist-consent',
};

function readReferralPrefill(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (new URLSearchParams(window.location.search).get('ref') ?? '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export default function WaitlistForm() {
  const [values, setValues] = useState<WaitlistFormValues>(() => emptyWaitlistValues(readReferralPrefill()));
  const [fieldErrors, setFieldErrors] = useState<WaitlistFieldErrors>({});
  const [globalError, setGlobalError] = useState('');
  const [state, setState] = useState<FormState>('idle');
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const sending = state === 'sending';

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (state === 'joined' || state === 'duplicate') resultHeadingRef.current?.focus();
  }, [state]);

  const clearFieldError = (field: WaitlistField) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const setField = <K extends keyof WaitlistFormValues>(key: K, value: WaitlistFormValues[K], field: WaitlistField = key as WaitlistField) => {
    setValues((current) => ({ ...current, [key]: value }));
    clearFieldError(field);
    if (globalError) setGlobalError('');
    if (state === 'error') setState('idle');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const errors = validateWaitlistValues(values);
    setFieldErrors(errors);
    const invalidFields = Object.keys(errors) as WaitlistField[];
    if (invalidFields.length > 0) {
      setGlobalError('');
      setState('error');
      document.getElementById(fieldIds[invalidFields[0]])?.focus();
      return;
    }
    setState('sending');
    setGlobalError('');
    try {
      const result = await joinEarlyAccessWaitlist(buildWaitlistPayload(values));
      setState(result.status === 'joined' ? 'joined' : 'duplicate');
    } catch (error) {
      if (error instanceof WaitlistError && error.kind === 'field' && error.field) {
        setFieldErrors({ [error.field]: error.message });
        setGlobalError('');
        setState('error');
        document.getElementById(fieldIds[error.field])?.focus();
        return;
      }
      setGlobalError(error instanceof WaitlistError ? error.message : "We couldn't add you to the waitlist. Try again.");
      setState('error');
    }
  };

  const resetForm = () => {
    setValues(emptyWaitlistValues());
    setFieldErrors({});
    setGlobalError('');
    setState('idle');
  };

  const invalid = (field: WaitlistField) => (fieldErrors[field] ? true : undefined);
  const describedBy = (field: WaitlistField, extra?: string) => (
    fieldErrors[field] ? `${extra ? `${extra} ` : ''}${fieldIds[field]}-error` : extra
  );

  if (state === 'joined' || state === 'duplicate') {
    const joined = state === 'joined';
    return (
      <div className={`waitlist-card waitlist-result ${joined ? 'waitlist-success' : 'waitlist-duplicate'}`} data-waitlist-state={joined ? 'success' : 'duplicate'} aria-live="polite">
        <span className="waitlist-result-icon" aria-hidden="true"><Check size={24} /></span>
        <h3 ref={resultHeadingRef} tabIndex={-1}>{joined ? "You're on the list" : "You're already on the list"}</h3>
        {joined ? (
          <p className="waitlist-confirmation">You&apos;re on the waitlist. We&apos;ll send your early access invite soon.</p>
        ) : (
          <p className="waitlist-confirmation">This email is already on the early access waitlist. We&apos;ll send your invite when your batch opens.</p>
        )}
        <p className="waitlist-result-note">No payment details are needed. Early access invites are sent by email in batches.</p>
        <button type="button" className="button button-outline" onClick={resetForm}>Use a different email</button>
      </div>
    );
  }

  return (
    <div className="waitlist-card">
      <div className="waitlist-card-head">
        <span className="eyebrow">JOIN THE WAITLIST</span>
        <h3>Save your place for early access</h3>
        <p>Takes less than a minute. Email is the only required field.</p>
      </div>
      <form className="waitlist-form" onSubmit={handleSubmit} noValidate aria-busy={sending}>
        <div className="waitlist-grid">
          <div className={`waitlist-field waitlist-field--full${fieldErrors.email ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-email">Email address <span className="field-tag" aria-hidden="true">Required</span></label>
            <input
              id="waitlist-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              required
              maxLength={254}
              placeholder="you@example.com"
              value={values.email}
              onChange={(event) => setField('email', event.currentTarget.value)}
              disabled={sending}
              aria-invalid={invalid('email')}
              aria-describedby={describedBy('email')}
            />
            {fieldErrors.email && <p id="waitlist-email-error" className="waitlist-field-error" role="alert">{fieldErrors.email}</p>}
          </div>

          <div className={`waitlist-field${fieldErrors.name ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-name">Full name <span className="field-tag field-tag--muted" aria-hidden="true">Optional</span></label>
            <input
              id="waitlist-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={80}
              placeholder="e.g. Ada Okafor"
              value={values.name}
              onChange={(event) => setField('name', event.currentTarget.value)}
              disabled={sending}
              aria-invalid={invalid('name')}
              aria-describedby={describedBy('name')}
            />
            {fieldErrors.name && <p id="waitlist-name-error" className="waitlist-field-error" role="alert">{fieldErrors.name}</p>}
          </div>

          <div className={`waitlist-field${fieldErrors.roleIntent ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-role">I am joining as</label>
            <select
              id="waitlist-role"
              name="roleIntent"
              value={values.roleIntent}
              onChange={(event) => setField('roleIntent', event.currentTarget.value as WaitlistFormValues['roleIntent'])}
              disabled={sending}
              aria-invalid={invalid('roleIntent')}
              aria-describedby={describedBy('roleIntent')}
            >
              {WAITLIST_ROLES.map((role) => <option value={role.value} key={role.value}>{role.label}</option>)}
            </select>
            {fieldErrors.roleIntent && <p id="waitlist-role-error" className="waitlist-field-error" role="alert">{fieldErrors.roleIntent}</p>}
          </div>

          <div className={`waitlist-field${fieldErrors.state ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-state">State / region <span className="field-tag field-tag--muted" aria-hidden="true">Optional</span></label>
            <input
              id="waitlist-state"
              name="state"
              type="text"
              autoComplete="address-level1"
              maxLength={60}
              placeholder="e.g. Lagos"
              value={values.state}
              onChange={(event) => setField('state', event.currentTarget.value)}
              disabled={sending}
              aria-invalid={invalid('state')}
              aria-describedby={describedBy('state')}
            />
            {fieldErrors.state && <p id="waitlist-state-error" className="waitlist-field-error" role="alert">{fieldErrors.state}</p>}
          </div>

          <div className={`waitlist-field${fieldErrors.country ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-country">Country</label>
            <select
              id="waitlist-country"
              name="country"
              autoComplete="country"
              value={values.country}
              onChange={(event) => setField('country', event.currentTarget.value)}
              disabled={sending}
              aria-invalid={invalid('country')}
              aria-describedby={describedBy('country')}
            >
              {WAITLIST_COUNTRIES.map((country) => <option value={country.code} key={country.code}>{country.name}</option>)}
            </select>
            {fieldErrors.country && <p id="waitlist-country-error" className="waitlist-field-error" role="alert">{fieldErrors.country}</p>}
          </div>

          <div className={`waitlist-field${fieldErrors.referralCode ? ' has-error' : ''}`}>
            <label htmlFor="waitlist-referral">Referral code <span className="field-tag field-tag--muted" aria-hidden="true">Optional</span></label>
            <input
              id="waitlist-referral"
              name="referralCode"
              type="text"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              placeholder="e.g. SIGNAL-AB12CD34"
              value={values.referralCode}
              onChange={(event) => setField('referralCode', event.currentTarget.value)}
              disabled={sending}
              aria-invalid={invalid('referralCode')}
              aria-describedby={describedBy('referralCode')}
            />
            {fieldErrors.referralCode && <p id="waitlist-referral-error" className="waitlist-field-error" role="alert">{fieldErrors.referralCode}</p>}
          </div>

          <div className={`waitlist-field waitlist-field--full waitlist-consent-field${fieldErrors.consent ? ' has-error' : ''}`}>
            <label className="waitlist-consent" htmlFor="waitlist-consent">
              <input
                id="waitlist-consent"
                name="consent"
                type="checkbox"
                checked={values.consent}
                onChange={(event) => setField('consent', event.currentTarget.checked)}
                disabled={sending}
                required
                aria-invalid={invalid('consent')}
                aria-describedby={describedBy('consent')}
              />
              <span>I agree to be contacted by email about Project Signal early access and understand my details are stored securely on the waitlist.</span>
            </label>
            {fieldErrors.consent && <p id="waitlist-consent-error" className="waitlist-field-error" role="alert">{fieldErrors.consent}</p>}
          </div>
        </div>

        {!online && (
          <p className="waitlist-offline" role="status"><WifiOff size={16} aria-hidden="true" /> You&apos;re offline. Connect to join the waitlist.</p>
        )}
        {globalError && (
          <p className="waitlist-alert" role="alert">{globalError}</p>
        )}

        <button type="submit" className="button button-orange waitlist-submit" disabled={sending}>
          {sending ? 'Joining the waitlist…' : 'Join the early access waitlist'}
          {sending ? <Loader2 className="waitlist-spin" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <p className="waitlist-privacy">
          <LockKeyhole size={13} aria-hidden="true" />
          <span>Read our <a href="./legal/privacy.html">privacy summary</a> and <a href="./legal/terms.html">early access terms</a>. No payment details are needed.</span>
        </p>
      </form>
    </div>
  );
}
