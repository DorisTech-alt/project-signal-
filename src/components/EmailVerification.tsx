import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { ArrowRight } from 'lucide-react';

export type EmailVerificationErrorKind =
  | 'wrong_code'
  | 'expired_code'
  | 'offline'
  | null;

type EmailVerificationProps = {
  email: string;
  isSubmitting: boolean;
  isResending: boolean;
  isOffline: boolean;
  resendEnabled: boolean;
  errorKind: EmailVerificationErrorKind;
  errorMessage: string;
  statusMessage: string;
  codeLength?: 6 | 8;
  onVerify: (code: string) => void;
  onResend: () => void;
  onHelp: () => void;
  onBrowse: () => void;
};

export default function EmailVerification({
  email,
  isSubmitting,
  isResending,
  isOffline,
  resendEnabled,
  errorKind,
  errorMessage,
  statusMessage,
  // Supabase defaults to a 6-digit OTP; verify the hosted Auth setting before release.
  codeLength = 6,
  onVerify,
  onResend,
  onHelp,
  onBrowse,
}: EmailVerificationProps) {
  const id = useId();
  const errorId = `email-verification-error-${id}`;
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: codeLength }, () => ''),
  );
  const [resendRequested, setResendRequested] = useState(false);

  useEffect(() => {
    setDigits(Array.from({ length: codeLength }, () => ''));
    inputs.current[0]?.focus();
  }, [codeLength]);

  useEffect(() => {
    if (!isResending) setResendRequested(false);
  }, [isResending]);

  const code = digits.join('');

  // errorKind takes priority. errorMessage is the generic catch-all.
  const errorText =
    errorKind === 'wrong_code'
      ? "That code didn't work. Check and try again."
      : errorKind === 'expired_code'
        ? 'That code expired. Request a new one.'
        : errorKind === 'offline' || isOffline
          ? "You're offline. Check your connection."
          : errorMessage.trim();

  const applyDigits = (rawValue: string, startIndex: number) => {
    const cleanValue = rawValue.replace(/\\D/g, '').slice(0, codeLength);
    if (!cleanValue) return;

    const start = cleanValue.length === codeLength ? 0 : startIndex;
    const nextDigits = Array.from({ length: codeLength }, () => '');

    cleanValue.split('').forEach((digit, offset) => {
      const position = start + offset;
      if (position < codeLength) nextDigits[position] = digit;
    });

    setDigits(nextDigits);
    const nextPosition = Math.min(start + cleanValue.length, codeLength - 1);
    inputs.current[nextPosition]?.focus();
  };

  const handleChange = (index: number, rawValue: string) => {
    const cleanValue = rawValue.replace(/\\D/g, '');

    if (cleanValue.length > 1) {
      applyDigits(cleanValue, index);
      return;
    }

    setDigits((current) =>
      current.map((digit, position) =>
        position === index ? cleanValue : digit,
      ),
    );

    if (cleanValue && index < codeLength - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (
    event: ClipboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    const cleanValue = event.clipboardData
      .getData('text')
      .replace(/\\D/g, '');

    if (!cleanValue) return;

    event.preventDefault();
    applyDigits(cleanValue, index);
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
      return;
    }

    if (event.key === 'ArrowRight' && index < codeLength - 1) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
      return;
    }

    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits((current) =>
        current.map((digit, position) =>
          position === index - 1 ? '' : digit,
        ),
      );
      inputs.current[index - 1]?.focus();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      code.length !== codeLength ||
      isSubmitting ||
      isOffline
    ) {
      return;
    }

    onVerify(code);
  };

  return (
    <section
      className="auth-card email-verification"
      aria-busy={isSubmitting}
    >
      <div className="auth-mark">
        <img src="/signal.svg" width="42" height="42" alt="" />
      </div>

      <div className="auth-step">
        <h2>Check your email</h2>
        <p className="auth-caption">
          Enter the {codeLength}-digit code sent to <b>{email.trim()}</b>.
        </p>

        <form
          className="auth-form email-verification-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <fieldset
            className="auth-code-field"
            aria-describedby={errorText ? errorId : undefined}
          >
            <legend>Email code</legend>
            <div
              className="auth-code-inputs"
              data-code-length={codeLength}
            >
              {Array.from({ length: codeLength }, (_, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    inputs.current[index] = element;
                  }}
                  className="auth-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  pattern="[0-9]*"
                  maxLength={codeLength}
                  value={digits[index] ?? ''}
                  disabled={isSubmitting}
                  aria-label={
                    index === 0
                      ? 'Email code'
                      : `Email code digit ${index + 1} of ${codeLength}`
                  }
                  aria-invalid={Boolean(errorText)}
                  aria-describedby={errorText ? errorId : undefined}
                  onChange={(event) =>
                    handleChange(index, event.currentTarget.value)
                  }
                  onPaste={(event) => handlePaste(event, index)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                />
              ))}
            </div>
          </fieldset>

          {errorText && (
            <p id={errorId} className="auth-feedback error" role="alert">
              {errorText}
            </p>
          )}

          {statusMessage && !errorText && (
            <p className="auth-feedback" role="status">
              {statusMessage}
            </p>
          )}

          <button
            type="submit"
            className="primary-button auth-submit"
            disabled={
              isSubmitting ||
              isOffline ||
              code.length !== codeLength
            }
          >
            {isSubmitting && !resendRequested && (
              <span
                className="email-verification-spinner"
                aria-hidden="true"
              />
            )}
            <span>Verify</span>
            <ArrowRight size={17} />
          </button>

          <div className="auth-code-actions">
            <button
              type="button"
              className="text-button email-verification-resend"
              data-highlighted={errorKind === 'expired_code'}
              disabled={
                !resendEnabled ||
                isResending ||
                isSubmitting ||
                isOffline
              }
              onClick={() => {
                setResendRequested(true);
                setDigits(Array.from({ length: codeLength }, () => ''));
                inputs.current[0]?.focus();
                onResend();
              }}
            >
              {isResending && resendRequested && (
                <span
                  className="email-verification-spinner"
                  aria-hidden="true"
                />
              )}
              <span>Resend code</span>
            </button>
          </div>
        </form>
      </div>

      <div className="auth-bottom">
        <button
          type="button"
          className="text-button"
          disabled={isSubmitting}
          onClick={onHelp}
        >
          Need help?
        </button>
        <button
          type="button"
          className="text-button"
          disabled={isSubmitting}
          onClick={onBrowse}
        >
          Browse first
        </button>
      </div>
    </section>
  );
}
