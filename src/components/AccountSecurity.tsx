import { feedback } from '../lib/feedback';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

export default function AccountSecurity() {
  const [factorId, setFactorId] = useState('');
  const [qr, setQr] = useState('');
  const [pending, setPending] = useState(false);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = async () => {
    setLoading(true);
    setMessage('');
    try {
      if (!supabase) throw new Error('Account services are unavailable.');
      const [factors, level] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (factors.error || level.error) throw new Error('Security settings could not be loaded.');
      const verifiedFactor = factors.data.totp.find(factor => factor.status === 'verified');
      const unfinished = factors.data.all.find(factor => factor.factor_type === 'totp' && factor.status === 'unverified');
      setFactorId(verifiedFactor?.id ?? unfinished?.id ?? '');
      setPending(!verifiedFactor && Boolean(unfinished));
      setVerified(level.data.currentLevel === 'aal2');
    } catch {
      setMessage('Security settings could not be loaded. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const enroll = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Project Signal ${new Date().toISOString().slice(0, 10)}`,
      });
      if (error) throw error;
      setPending(true);
      setFactorId(data.id);
      setQr(data.totp.qr_code.startsWith('data:image/svg+xml')
        ? data.totp.qr_code
        : `data:image/svg+xml;utf8,${encodeURIComponent(data.totp.qr_code)}`);
      setSecret(data.totp.secret);
    } catch {
      setMessage('Authenticator setup failed. Refresh your account and remove any unfinished setup before trying again.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !factorId || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      setVerified(true);
      setPending(false);
      setCode('');
      setQr('');
      setSecret('');
      setMessage('Authenticator verified.');
      feedback('success');
      window.dispatchEvent(new Event('signal:security-updated'));
    } catch {
      setMessage('The code could not be verified. Check your authenticator and try again.');
    } finally {
      setBusy(false);
    }
  };

  const cancelSetup = async () => {
    if (!supabase || !factorId || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      setFactorId('');
      setPending(false);
      setQr('');
      setSecret('');
      setCode('');
      setMessage('Unfinished authenticator setup cancelled.');
    } catch {
      setMessage('The unfinished setup could not be removed. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel product-workspace-panel">
      <h3>Account security</h3>
      <p>Automatic lock: 5 minutes of inactivity. Resume with device unlock on Android, or sign in again.</p>
      <p>Protect your account with an authenticator. Staff access requires verification for each session.</p>
      {loading ? <p role="status">Loading security settings…</p> : verified
        ? <p className="product-data-pill">Two-step verification active</p>
        : <>
          {!factorId && <button type="button" className="outline-button" disabled={busy} onClick={() => void enroll()}>Set up authenticator</button>}
          {qr && <div className="mfa-setup">
            <img src={qr} width={190} height={190} alt="Private authenticator setup QR code" />
            <p>Scan this code in your authenticator app. If scanning is unavailable, enter the setup key privately. Do not share either with anyone.</p>
            <code className="mfa-secret">{secret}</code>
          </div>}
          {pending && <button type="button" className="text-button" disabled={busy} onClick={() => void cancelSetup()}>Cancel unfinished setup</button>}
          {factorId && <form className="product-workspace-form" onSubmit={verify}>
            <label>Authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} disabled={busy} onChange={event => setCode(event.target.value)}/></label>
            <button type="submit" className="primary-button" disabled={busy || code.length !== 6}>{busy ? 'Verifying…' : 'Verify code'}</button>
          </form>}
        </>}
      {message && <p role="status">{message}</p>}
      {!loading && message.includes('could not be loaded') && <button type="button" className="outline-button" disabled={busy} onClick={() => void refresh()}>Retry security settings</button>}
    </section>
  );
}
