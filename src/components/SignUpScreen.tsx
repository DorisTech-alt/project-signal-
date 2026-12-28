import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';

type SignUpScreenProps = {
  name: string;
  email: string;
  password: string;
  isSubmitting: boolean;
  isOffline?: boolean;
  errorMessage?: string;
  statusMessage?: string;
  inviteCode?: string;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onInviteCodeChange?: (value: string) => void;
  onPasswordFocus?: () => void;
  onPasswordBlur?: () => void;
  onSubmit: () => void;
  onLogin: () => void;
  onHelp: () => void;
  onBrowse: () => void;
};

export default function SignUpScreen({
  name,
  email,
  password,
  isSubmitting,
  isOffline = false,
  errorMessage,
  statusMessage,
  inviteCode = '',
  onNameChange,
  onEmailChange,
  onPasswordChange,
  onInviteCodeChange,
  onPasswordFocus,
  onPasswordBlur,
  onSubmit,
  onLogin,
  onHelp,
  onBrowse,
}: SignUpScreenProps) {
  const emailRef = useRef<HTMLInputElement>(null);
  const [emailValid, setEmailValid] = useState(false);

  // Read the browser's native email validity after the controlled value is rendered.
  // This also handles email values supplied by the parent before the first interaction.
  useEffect(() => {
    setEmailValid(emailRef.current?.validity.valid ?? false);
  }, [email]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) {
      event.currentTarget.reportValidity();
      return;
    }
    onSubmit();
  };

  const canContinue =
    name.trim().length > 0 &&
    emailValid &&
    password.length >= 8 &&
    password.length <= 128 &&
    !isSubmitting &&
    !isOffline;

  return (
    <section className="auth-card" aria-busy={isSubmitting}>
      <div className="auth-mark">
        <img src="/signal.svg" width="42" height="42" alt="" />
      </div>
      <div className="auth-step">
        <h2>Create your account</h2>
        <p className="auth-caption">Enter your details to get started. You’ll verify your email next.</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="signup-name">
            Full name
            <input
              id="signup-name"
              autoComplete="name"
              required
              maxLength={80}
              value={name}
              disabled={isSubmitting}
              onChange={(event) => onNameChange(event.currentTarget.value)}
            />
          </label>

          <label htmlFor="signup-email">
            Email address
            <input
              ref={emailRef}
              id="signup-email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={254}
              placeholder="you@example.com"
              value={email}
              disabled={isSubmitting}
              aria-invalid={email.trim().length > 0 && !emailValid ? true : undefined}
              onChange={(event) => {
                onEmailChange(event.currentTarget.value);
                setEmailValid(event.currentTarget.validity.valid);
              }}
              onBlur={(event) => setEmailValid(event.currentTarget.validity.valid)}
            />
          </label>

          <label htmlFor="signup-password">
            Password
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={password}
              disabled={isSubmitting}
              aria-describedby="signup-password-help"
              onChange={(event) => onPasswordChange(event.currentTarget.value)}
              onFocus={onPasswordFocus}
              onBlur={onPasswordBlur}
            />
          </label>
          <small id="signup-password-help" className="auth-field-help">Use at least 8 characters.</small>

          <label htmlFor="signup-invite-code">
            Have an invite code? Optional
            <input
              id="signup-invite-code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              placeholder="SIGNAL-XXXXXXXX"
              value={inviteCode}
              disabled={isSubmitting}
              aria-describedby="signup-invite-code-help"
              onChange={(event) => onInviteCodeChange?.(event.currentTarget.value)}
            />
          </label>
          <small id="signup-invite-code-help" className="auth-field-help">You can add or redeem an invite code later in Settings.</small>

          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={!canContinue}
          >
            {isSubmitting ? 'Please wait…' : 'Continue'}
            <ArrowRight size={17} />
          </button>
        </form>

        {isOffline && (
          <p className="auth-feedback error" role="status">
            You’re offline. Connect to the internet to create your account.
          </p>
        )}
        {errorMessage && (
          <p className="auth-feedback error" role="alert">
            {errorMessage}
          </p>
        )}
        {statusMessage && (
          <p className="auth-feedback" role="status">
            {statusMessage}
          </p>
        )}
      </div>

      <div className="auth-bottom">
        <button type="button" className="text-button" disabled={isSubmitting} onClick={onHelp}>
          Need help?
        </button>
        <button type="button" className="text-button" disabled={isSubmitting} onClick={onBrowse}>
          Browse first
        </button>
        <button type="button" className="text-button" disabled={isSubmitting} onClick={onLogin}>
          Sign in
        </button>
      </div>
    </section>
  );
}
