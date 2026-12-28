import { useCallback, useEffect, useState } from 'react';
import SettingsToggle from './SettingsToggle';
import {
  getScreenshotsAllowed,
  screenshotSettingsAvailable,
  setScreenshotsAllowed,
} from '../lib/screenshotProtection';

export default function ScreenshotSettings() {
  const available = screenshotSettingsAvailable();
  const [allowed, setAllowed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setAllowed(await getScreenshotsAllowed());
    } catch {
      setError("Your screenshot setting couldn't be loaded. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (available) void load();
    else setLoading(false);
  }, [available, load]);

  const update = async (nextAllowed: boolean) => {
    if (busy || loading) return;
    if (!nextAllowed && !window.confirm("Block screenshots and screen previews? You won't be able to capture this app.")) return;

    setBusy(true);
    setError('');
    try {
      const saved = await setScreenshotsAllowed(nextAllowed);
      setAllowed(saved);
    } catch {
      setError("Your screenshot setting couldn't be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!available) return null;

  return (
    <section className="panel product-workspace-panel">
      <h3>Screen privacy</h3>
      {loading ? (
        <p role="status">Loading screenshot settings…</p>
      ) : error && !allowed && !busy ? (
        <>
          <p className="auth-feedback error" role="alert">{error}</p>
          <button type="button" className="outline-button" onClick={() => void load()}>Retry</button>
        </>
      ) : (
        <div className="preference-row">
          <span>
            <b>Allow screenshots</b>
            <small>Turn off to block screenshots. Verification, codes and payment screens stay protected either way.</small>
          </span>
          <SettingsToggle
            checked={allowed}
            disabled={loading || busy}
            label="Allow screenshots"
            onChange={(next) => void update(next)}
          />
        </div>
      )}
      {error && (allowed || busy) && <p className="auth-feedback error" role="alert">{error}</p>}
    </section>
  );
}
