import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

type Props = { email: string; onProtected: (routeName: string | null) => void | Promise<void>; onDeleted: () => void };

export default function DeleteAccountAction({ email, onProtected, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [typedEmail, setTypedEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [protectionError, setProtectionError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const matches = typedEmail === email;

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  const close = () => {
    if (busy) return;
    setOpen(false); setTypedEmail(''); setError(''); void Promise.resolve(onProtected(null)).catch(() => {});
  };

  const confirm = async () => {
    if (!supabase || !matches || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('delete-account', { body: { emailConfirmation: typedEmail } });
      if (invokeError || data?.deleted !== true) throw new Error('Deletion failed');
      setOpen(false); onDeleted();
    } catch { setError("Couldn't delete your account. Try again."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" className="settings-destructive-button" onClick={() => {
        setTypedEmail(''); setError(''); setProtectionError('');
        void Promise.resolve(onProtected('delete-account')).then(() => setOpen(true)).catch(() => setProtectionError("Couldn't open secure confirmation. Try again."));
      }}>Delete account</button>
      {protectionError && <p className="settings-dialog-message" role="alert">{protectionError}</p>}
      <dialog ref={dialog} className="settings-dialog" aria-labelledby="delete-account-title"
        onCancel={event => { event.preventDefault(); close(); }}>
        <h2 id="delete-account-title">Delete account</h2>
        <p>This permanently deletes your account, posts, messages, and verification data. This cannot be undone.</p>
        <label className="delete-account-confirm-label" htmlFor="delete-account-email">Type your email to confirm.</label>
        <input id="delete-account-email" type="email" autoComplete="email" value={typedEmail} disabled={busy}
          onChange={event => setTypedEmail(event.target.value)} />
        {error && <p className="settings-dialog-message" role="alert">{error}</p>}
        <div className="settings-dialog-actions">
          <button type="button" className="outline-button" disabled={busy} onClick={close}>Cancel</button>
          <button type="button" className="primary-button" disabled={!matches || busy} onClick={() => void confirm()}>Delete account</button>
        </div>
      </dialog>
    </>
  );
}
