import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { createAuthFlowClient, supabase } from '../lib/supabase';
import { deviceAccess, installationSecret } from '../lib/deviceAccess';
import { feedback } from '../lib/feedback';
import { fetchInstitutions, type Institution } from '../services/institutionApi';
import { EarlyAccessError, INVITE_FAILURE_MESSAGE, INVITE_SUCCESS_MESSAGE, redeemEarlyAccess } from '../services/earlyAccessApi';
import SignUpScreen from './SignUpScreen';
import EmailVerification, { type EmailVerificationErrorKind } from './EmailVerification';

type Mode = 'login' | 'signup' | 'recover';
type Step = 'details' | 'code' | 'onboarding' | 'password';
const cooldownKey = 'signal:email-code-next-at';

function classifyVerificationError(cause: unknown, offline: boolean): EmailVerificationErrorKind {
  const detail = cause && typeof cause === 'object' ? (cause as Record<string, unknown>) : {};
  const code = [detail.code, detail.error_code].filter((value): value is string => typeof value === 'string').join(' ').toLowerCase();
  const message = [detail.message, detail.msg, detail.name].filter((value): value is string => typeof value === 'string').join(' ').toLowerCase();

  if (offline || /failed to fetch|network error|network request failed|offline|connection lost|internet disconnected/.test(message)) return 'offline';
  if (/otp_expired|token_expired|expired_token/.test(code) || /expired|token has expired or is invalid/.test(message)) return 'expired_code';
  if (/otp_invalid|invalid_token/.test(code) || /wrong|incorrect|invalid\s+(?:verification\s+)?(?:code|otp|token)|(?:code|otp|token)\s+(?:is\s+)?invalid/.test(message)) return 'wrong_code';
  return null;
}

function readCooldown() {
  try {
    return Math.min(Number(sessionStorage.getItem(cooldownKey)) || 0, Date.now() + 60000);
  } catch {
    return 0;
  }
}

function institutionOption(institution: Institution) {
  const type = institution.institution_type === 'university' ? 'University' : 'Polytechnic';
  return institution.name + ' — ' + institution.ownership + ' ' + type;
}

export default function AuthAccess({
  onHelp,
  onBrowse,
  initialMode = 'login',
  onSensitiveRoute,
  onAuthenticated,
}: {
  onHelp: () => void;
  onBrowse: () => void;
  initialMode?: 'login' | 'signup';
  onSensitiveRoute: (routeName: string | null) => void;
  onAuthenticated?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accountType, setAccountType] = useState<'regular' | 'student'>('regular');
  const [institutionName, setInstitutionName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [directoryLoaded, setDirectoryLoaded] = useState(false);
  const [directoryError, setDirectoryError] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verificationErrorKind, setVerificationErrorKind] = useState<EmailVerificationErrorKind>(null);
  const [message, setMessage] = useState('');
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [clock, setClock] = useState(Date.now());
  const [nextSend, setNextSend] = useState(readCooldown);
  // Screenshots stay allowed on the ordinary login and sign-up forms. A password
  // field only narrows that while it actually holds focus, and the key records
  // which mode/step pair owns the focus so a field unmounting can never leave a
  // stale protection behind on the next screen.
  const [passwordFocusKey, setPasswordFocusKey] = useState<string | null>(null);

  const lock = useRef(false);
  const passwordClient = useRef<ReturnType<typeof createAuthFlowClient> | null>(null);
  const proofClient = useRef<ReturnType<typeof createAuthFlowClient> | null>(null);
  const pending = useRef<Session | null>(null);
  const device = useRef('');
  const remaining = Math.max(0, Math.ceil((nextSend - clock) / 1000));

  const focusKey = mode + ':' + step;

  useLayoutEffect(() => {
    const routeName = step === 'code'
      ? 'otp'
      : step === 'password' || passwordFocusKey === focusKey
        ? 'password'
        : null;
    onSensitiveRoute(routeName);
  }, [focusKey, passwordFocusKey, onSensitiveRoute]);

  useEffect(() => () => onSensitiveRoute(null), [onSensitiveRoute]);

  const clear = () => {
    const clients = [passwordClient.current, proofClient.current];
    passwordClient.current = null;
    proofClient.current = null;
    pending.current = null;
    device.current = '';
    for (const client of clients) void client?.auth.signOut({ scope: 'local' }).catch(() => {});
  };

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => {
      window.clearInterval(timer);
      clear();
    };
  }, []);

  useEffect(() => {
    const updateConnection = () => setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    updateConnection();
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  useEffect(() => {
    if (step !== 'onboarding' || accountType !== 'student' || directoryLoaded) return;
    let active = true;
    void fetchInstitutions()
      .then((items) => {
        if (active) {
          setInstitutions(items);
          setDirectoryLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setDirectoryError('The institution directory could not be loaded. You can still enter your institution or choose None.');
          setDirectoryLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [step, accountType, directoryLoaded]);

  const reset = (next: Mode) => {
    if (lock.current) return;
    clear();
    setMode(next);
    setStep('details');
    setPassword('');
    setConfirm('');
    setVisible(false);
    setPasswordFocusKey(null);
    setError('');
    setVerificationErrorKind(null);
    setMessage('');
    setAccountType('regular');
    setInstitutionName('');
    setInviteCode('');
    setInstitutions([]);
    setDirectoryLoaded(false);
    setDirectoryError('');
  };

  const wait = () => {
    const until = Date.now() + 60000;
    setNextSend(until);
    setClock(Date.now());
    try {
      sessionStorage.setItem(cooldownKey, String(until));
    } catch {
      // Keep the resend timer in memory.
    }
  };

  const adopt = async (session: Session) => {
    if (!supabase) throw new Error('unavailable');
    const owner = passwordClient.current;
    passwordClient.current = null;
    const result = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (result.error) {
      await owner?.auth.signOut({ scope: 'local' }).catch(() => {});
      throw result.error;
    }
    pending.current = null;
    device.current = '';
    setPassword('');
    feedback('success');
    onAuthenticated?.();
  };

  const send = async (resend = false) => {
    if (Date.now() < nextSend) throw new Error('Resend is temporarily unavailable. Try again shortly.');
    const client = proofClient.current ?? createAuthFlowClient('email-proof');
    proofClient.current = client;
    const result =
      mode === 'recover'
        ? await client.auth.resetPasswordForEmail(email.trim())
        : mode === 'signup' && resend
          ? await client.auth.resend({ type: 'signup', email: email.trim() })
          : await client.auth.signInWithOtp({
              email: email.trim(),
              options: { shouldCreateUser: false },
            });
    if (result.error) {
      if (result.error.status === 429) wait();
      throw new Error('Code request failed. Please try again shortly.');
    }
    wait();
    setStep('code');
    setMessage('Check your inbox for the code.');
    feedback('success');
  };

  const accountSetupIsPending = async (session: Session) => {
    const client = passwordClient.current;
    if (!client) throw new Error('Your account details could not be checked. Try again.');
    const result = await client
      .from('profiles')
      .select('account_setup_completed')
      .eq('id', session.user.id)
      .single();
    if (result.error || !result.data) {
      throw new Error('Your account details could not be checked. Try again.');
    }
    return result.data.account_setup_completed !== true;
  };

  const showOnboarding = () => {
    setError('');
    setMessage('Choose your account type to finish setting up your account.');
    setStep('onboarding');
  };

  const start = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (lock.current || !supabase) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setVerificationErrorKind(null);
    setMessage('');

    try {
      if (step === 'onboarding') {
        const client = passwordClient.current;
        const session = pending.current;
        if (!client || !session) throw new Error('Return to log in and try again.');

        let institutionId: string | null = null;
        let institutionNameValue: string | null = null;
        if (accountType === 'student') {
          const school = institutionName.trim();
          const selected = institutions.find((item) => institutionOption(item) === school);
          if (selected) {
            institutionId = selected.id;
          } else if (school && school !== 'None (no institution)') {
            if (school.length < 2 || school.length > 160) {
              throw new Error('Enter an institution name or choose None.');
            }
            institutionNameValue = school;
          }
        } else if (institutionName.trim()) {
          setInstitutionName('');
        }

        const result = await client.rpc('complete_account_setup', {
          p_account_type: accountType,
          p_institution_id: institutionId,
          p_institution_name: institutionNameValue,
        });
        if (result.error) throw new Error('Account details could not be saved. Try again.');

        // Redeem an optional invite code before adopting the session so any failure
        // stays non-blocking and the account can still finish setup.
        let inviteToast = '';
        const code = inviteCode.trim();
        if (code) {
          try {
            await redeemEarlyAccess(code, client);
            window.dispatchEvent(new Event('signal:early-access-updated'));
            inviteToast = INVITE_SUCCESS_MESSAGE;
          } catch (cause) {
            // The account still finishes setup; only the invite is reported, in
            // one human sentence without technical detail.
            inviteToast = `Account ready. ${cause instanceof EarlyAccessError ? cause.message : INVITE_FAILURE_MESSAGE}`;
          }
        }
        setInviteCode('');
        await adopt(session);
        if (inviteToast) {
          window.dispatchEvent(new CustomEvent('signal:toast', { detail: inviteToast }));
        }
        return;
      }

      clear();
      if (mode === 'recover') {
        await send();
        return;
      }

      const client = createAuthFlowClient('password-login');
      passwordClient.current = client;

      if (mode === 'signup') {
        if (!name.trim()) throw new Error('Enter your name.');
        if (Date.now() < nextSend) throw new Error('Resend is temporarily unavailable. Try again shortly.');

        const result = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (result.error) {
          const backendMessage = result.error.message.toLowerCase();
          if (
            result.error.code === 'user_already_exists' ||
            backendMessage.includes('already registered') ||
            backendMessage.includes('already exists')
          ) {
            throw new Error('That email is already registered. Sign in instead.');
          }
          throw new Error("Couldn't create your account. Try again.");
        }

        if (result.data.session) {
          await client.auth.signOut({ scope: 'local' });
          await send();
        } else {
          wait();
          setStep('code');
          setMessage('Check your inbox for the code.');
        }
        return;
      }

      const result = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (result.error || !result.data.session) {
        throw new Error('Email or password is incorrect.');
      }

      pending.current = result.data.session;
      device.current = installationSecret(result.data.session.user.id);
      setPassword('');
      const deviceVerified = await deviceAccess(result.data.session, {
        action: 'authorize',
        device: device.current,
      });
      if (!deviceVerified) {
        setStep('code');
        await send();
        return;
      }

      if (await accountSetupIsPending(result.data.session)) showOnboarding();
      else await adopt(result.data.session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
      feedback('error');
      if (mode === 'login') setPassword('');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const resend = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setVerificationErrorKind(null);
    try {
      await send(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const verify = async (token: string) => {
    if (lock.current || !supabase) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setVerificationErrorKind(null);
    setMessage('');

    try {
      const proof = proofClient.current ?? createAuthFlowClient('email-proof');
      proofClient.current = proof;
      const result = await proof.auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: mode === 'recover' ? 'recovery' : 'email',
      });

      if (result.error) {
        const kind = classifyVerificationError(result.error, offline);
        setVerificationErrorKind(kind);
        setError(kind ? '' : "We couldn't verify that code. Check and try again.");
        feedback('error');
        return;
      }

      if (!result.data.session) {
        setError("We couldn't verify that code. Check and try again.");
        feedback('error');
        return;
      }

      if (mode === 'recover') {
        setPassword('');
        setStep('password');
        feedback('success');
        return;
      }

      let session = pending.current;
      if (mode === 'signup') {
        const login = await passwordClient.current!.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (login.error || !login.data.session) {
          throw new Error('Email verified. Return to log in with your password.');
        }
        session = login.data.session;
        pending.current = session;
        device.current = installationSecret(session.user.id);
      }

      if (!session) throw new Error('Return to log in and enter your password again.');
      const deviceVerified = await deviceAccess(session, {
        action: 'authorize',
        device: device.current,
        proof: result.data.session.access_token,
      });
      if (!deviceVerified) throw new Error('Device verification failed. Please log in again.');

      await proof.auth.signOut({ scope: 'local' }).catch(() => {});
      proofClient.current = null;

      if (mode === 'signup' || (await accountSetupIsPending(session))) {
        showOnboarding();
        return;
      }
      await adopt(session);
    } catch (cause) {
      const kind = classifyVerificationError(cause, offline);
      setVerificationErrorKind(kind);
      setError(kind ? '' : cause instanceof Error ? cause.message : 'Verification failed. Please try again.');
      feedback('error');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lock.current || !proofClient.current) return;
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await proofClient.current.auth.updateUser({ password });
      if (result.error) throw result.error;
      clear();
      setPassword('');
      setConfirm('');
      setStep('details');
      setMode('login');
      setMessage('Password saved. Log in with your new password.');
      feedback('success');
    } catch {
      setError('Password could not be saved. Check the requirements and try again.');
      feedback('error');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (mode === 'signup' && step === 'details') {
    return (
      <SignUpScreen
        name={name}
        email={email}
        password={password}
        isSubmitting={busy}
        isOffline={typeof navigator !== 'undefined' && !navigator.onLine}
        errorMessage={error}
        statusMessage={message}
        inviteCode={inviteCode}
        onNameChange={setName}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onInviteCodeChange={setInviteCode}
        onPasswordFocus={() => setPasswordFocusKey(focusKey)}
        onPasswordBlur={() => setPasswordFocusKey(null)}
        onSubmit={() => void start()}
        onLogin={() => reset('login')}
        onHelp={onHelp}
        onBrowse={onBrowse}
      />
    );
  }

  if (step === 'code') {
    return (
      <EmailVerification
        email={email}
        isSubmitting={busy}
        isResending={busy}
        isOffline={offline}
        resendEnabled={remaining === 0}
        codeLength={8}
        errorKind={verificationErrorKind}
        errorMessage={error}
        statusMessage={message}
        onVerify={(token) => void verify(token)}
        onResend={() => void resend()}
        onHelp={onHelp}
        onBrowse={onBrowse}
      />
    );
  }

  const title =
    step === 'password'
      ? 'Set a new password'
      : step === 'onboarding'
        ? 'Choose your account type'
        : mode === 'recover'
          ? 'Reset password'
          : 'Welcome back';

  return (
    <section className="auth-card" aria-busy={busy}>
      <div className="auth-mark">
        <img src="/signal.svg" width="42" height="42" alt="" />
      </div>
      {step === 'details' && mode !== 'recover' && (
        <div className="auth-tabs" aria-label="Account access">
          <button type="button" aria-pressed={mode === 'login'} disabled={busy} onClick={() => reset('login')}>
            Log in
          </button>
          <button type="button" aria-pressed={mode === 'signup'} disabled={busy} onClick={() => reset('signup')}>
            Sign up
          </button>
        </div>
      )}

      <div className="auth-step" key={mode + ':' + step}>
        <h2>{title}</h2>
        <p className="auth-caption">
          {step === 'password'
            ? 'Use at least 8 characters.'
            : step === 'onboarding'
              ? 'Choose a regular or student account. Institution details are optional.'
              : mode === 'recover'
                ? 'We’ll send a code to your email.'
                : 'Sign in to your account.'}
        </p>

        <form className="auth-form" onSubmit={step === 'password' ? save : start}>
          {step === 'details' && mode !== 'signup' && (
            <label htmlFor="auth-email">
              Email address
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={254}
                placeholder="you@example.com"
                value={email}
                disabled={busy}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}

          {step === 'onboarding' && (
            <>
              <fieldset className="auth-account-type">
                <legend>Account type</legend>
                <label>
                  <input
                    type="radio"
                    name="accountType"
                    value="regular"
                    checked={accountType === 'regular'}
                    disabled={busy}
                    onChange={() => setAccountType('regular')}
                  />
                  Regular user
                </label>
                <label>
                  <input
                    type="radio"
                    name="accountType"
                    value="student"
                    checked={accountType === 'student'}
                    disabled={busy}
                    onChange={() => setAccountType('student')}
                  />
                  Student
                </label>
              </fieldset>
              {accountType === 'student' && (
                <div className="auth-institution-field">
                  <label htmlFor="auth-institution">Institution (optional)</label>
                  <input
                    id="auth-institution"
                    autoComplete="organization"
                    list="auth-institutions"
                    maxLength={160}
                    placeholder="Search or enter an institution"
                    value={institutionName}
                    disabled={busy}
                    onChange={(event) => setInstitutionName(event.target.value)}
                  />
                  <datalist id="auth-institutions">
                    <option value="None (no institution)" />
                    {institutions.map((item) => (
                      <option key={item.id} value={institutionOption(item)} />
                    ))}
                  </datalist>
                  <small className="auth-field-help">
                    Choose a listed university or polytechnic, enter one that is not listed, or choose None.
                    This does not verify student status.
                  </small>
                  {!directoryLoaded && !directoryError && (
                    <small className="auth-field-help" role="status">Loading approved institutions…</small>
                  )}
                  {!directoryError && directoryLoaded && institutions.length === 0 && (
                    <small className="auth-field-help">
                      No approved institutions are listed yet. Enter your institution or choose None.
                    </small>
                  )}
                  {directoryError && (
                    <small className="auth-directory-error" role="status">{directoryError}</small>
                  )}
                </div>
              )}
              <div className="auth-invite-field">
                <label htmlFor="auth-invite-code">Invite code (optional)</label>
                <input
                  id="auth-invite-code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={40}
                  placeholder="SIGNAL-XXXXXXXX"
                  value={inviteCode}
                  disabled={busy}
                  aria-describedby="auth-invite-code-help"
                  onChange={(event) => setInviteCode(event.target.value)}
                />
                <small id="auth-invite-code-help" className="auth-field-help">
                  Have an invite code? Add it before continuing to apply Early Access perks. You can also redeem it later in Settings.
                </small>
              </div>
            </>
          )}

          {(step === 'password' || (step === 'details' && mode === 'login')) && (
            <>
              <label htmlFor="auth-password">
                {step === 'password' ? 'New password' : 'Password'}
                <span className="auth-password">
                  <input
                    id="auth-password"
                    type={visible ? 'text' : 'password'}
                    autoComplete={step === 'password' ? 'new-password' : 'current-password'}
                    required
                    minLength={step === 'password' ? 8 : 1}
                    maxLength={128}
                    value={password}
                    disabled={busy}
                    onChange={(event) => setPassword(event.target.value)}
                    onFocus={() => setPasswordFocusKey(focusKey)}
                    onBlur={() => setPasswordFocusKey(null)}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    disabled={busy}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              {step === 'password' && (
                <label htmlFor="auth-confirm">
                  Confirm password
                  <input
                    id="auth-confirm"
                    type={visible ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={confirm}
                    disabled={busy}
                    onChange={(event) => setConfirm(event.target.value)}
                    onFocus={() => setPasswordFocusKey(focusKey)}
                    onBlur={() => setPasswordFocusKey(null)}
                  />
                </label>
              )}
            </>
          )}

          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={busy || offline || !supabase || (step === 'details' && mode !== 'login' && remaining > 0)}
          >
            {busy && step === 'onboarding' && (
              <span className="email-verification-spinner" aria-hidden="true" />
            )}
            {busy && step !== 'onboarding'
              ? 'Please wait…'
              : step === 'password'
                ? 'Save password'
                : step === 'onboarding'
                  ? 'Continue'
                  : mode === 'recover'
                    ? 'Send reset code'
                    : 'Sign in'}
            <ArrowRight size={17} />
          </button>

        </form>

        {!supabase && (
          <p className="auth-feedback error" role="alert">
            Sign-in is unavailable. Please try again later.
          </p>
        )}
        {step === 'onboarding' && offline && (
          <p className="auth-feedback error" role="status">You're offline. Check your connection.</p>
        )}
        {error && !(step === 'onboarding' && offline) && <p className="auth-feedback error" role="alert">{error}</p>}
        {message && <p className="auth-feedback" role="status">{message}</p>}

        {step === 'details' && mode === 'login' && (
          <div className="auth-alternatives">
            <button type="button" className="text-button" disabled={busy} onClick={() => reset('recover')}>
              Forgot password?
            </button>
          </div>
        )}
        {mode === 'recover' && (
          <button type="button" className="text-button" disabled={busy} onClick={() => reset('login')}>
            <ArrowLeft size={14} /> Back to log in
          </button>
        )}
      </div>

      <div className="auth-bottom">
        <button type="button" className="text-button" disabled={busy} onClick={onHelp}>Need help?</button>
        <button type="button" className="text-button" disabled={busy} onClick={onBrowse}>Browse first</button>
        {mode === 'signup' && (
          <button type="button" className="text-button" disabled={busy} onClick={() => reset('login')}>Sign in</button>
        )}
      </div>
      <div className="auth-footnote"><Mail size={13} /> Email verification</div>
    </section>
  );
}
