import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LockKeyhole } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sessionExpired } from '../lib/sessionLock';
import { setProtectedForRoute } from '../lib/screenshotProtection';
const unlock = registerPlugin<{ authenticate(): Promise<{ verified: boolean }> }>('SignalUnlock');
const marker = 'signal:session-lock-user';
export function forgetSessionLock() { try { localStorage.removeItem(marker); } catch { /* Storage may be unavailable. */ } }
function wasSignedIn(userId: string) { try { return localStorage.getItem(marker) === userId; } catch { return true; } }
function routeForCurrentHash() {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  return hash === 'earn' ? 'payment' : hash;
}
export default function SessionGuard({ userId, children }: { userId: string; children: ReactNode }) {
  const [locked, setLocked] = useState(() => wasSignedIn(userId));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const last = useRef(Date.now()), mounted = useRef(true), generation = useRef(0);
  useEffect(() => { mounted.current = true; try { localStorage.setItem(marker, userId); } catch { setLocked(true); } return () => { mounted.current = false; generation.current++; }; }, [userId]);
  useEffect(() => {
    if (locked) {
      supabase?.auth.stopAutoRefresh();
      void setProtectedForRoute('lock').catch(() => {});
      return;
    }
    supabase?.auth.startAutoRefresh();
    const check = () => { if (sessionExpired(last.current)) { generation.current++; setLocked(true); return true; } return false; };
    const activity = (event: Event) => { if (!event.isTrusted || document.hidden || check()) return; last.current = Date.now(); };
    const resume = () => { if (!document.hidden) check(); };
    const events = ['pointerdown','pointermove','keydown','touchstart','wheel'];
    events.forEach(name => window.addEventListener(name, activity, { passive: true }));
    document.addEventListener('visibilitychange', resume); window.addEventListener('focus', resume);
    const timer = window.setInterval(check, 1000);
    return () => { clearInterval(timer); events.forEach(name => window.removeEventListener(name, activity)); document.removeEventListener('visibilitychange', resume); window.removeEventListener('focus', resume); };
  }, [locked]);
  const authenticate = async () => {
    setBusy(true); setMessage(''); const stamp = generation.current;
    try {
      const result = await unlock.authenticate();
      if (!result.verified) throw new Error();
      // A device check restores only a still-valid server session; never mint a login from biometrics.
      const { data, error } = await supabase!.auth.getUser();
      if (error || data.user?.id !== userId) throw new Error('Session expired. Sign in again.');
      if (mounted.current && stamp === generation.current) {
        await setProtectedForRoute(routeForCurrentHash()).catch(() => {});
        last.current = Date.now();
        setLocked(false);
      }
    } catch (error) { if (mounted.current) setMessage(error instanceof Error && error.message === 'Session expired. Sign in again.' ? error.message : 'Unlock was not completed. Retry or sign in again.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const signInAgain = async () => {
    setBusy(true); setMessage('');
    const { error } = await supabase!.auth.signOut({ scope: 'local' });
    if (error) { setMessage('Could not end the session. Check your connection and retry.'); setBusy(false); }
    else forgetSessionLock();
  };
  if (!locked) return <>{children}</>;
  return <main className="session-lock">
    <div className="session-lock-ambient" aria-hidden="true"><span/><span/><span/></div>
    <section className="panel session-lock-card" aria-labelledby="lock-title">
      <div className="session-lock-orbit" aria-hidden="true"><span className="session-lock-orbit-ring"/><span className="session-lock-orbit-core"><LockKeyhole size={34} strokeWidth={1.8}/></span><i/><b/></div>
      <p className="session-lock-eyebrow">PROJECT SIGNAL · ACCOUNT PROTECTION</p>
      <h1 id="lock-title">Welcome back</h1>
      <p className="session-lock-copy">Your session paused while you were away. Unlock to pick up where you left off.</p>
      <div className="session-lock-actions">
        {Capacitor.getPlatform() === 'android' && <button className="primary-button session-lock-unlock" disabled={busy} onClick={() => void authenticate()}>{busy ? 'Checking device…' : 'Unlock with device'}</button>}
        <button className="outline-button" disabled={busy} onClick={() => void signInAgain()}>Sign in again</button>
      </div>
      {message && <p className="session-lock-message" role="status">{message}</p>}
      <small>{Capacitor.getPlatform() === 'android' ? 'Use your fingerprint, supported face unlock or device PIN. Signing out requires normal login.' : 'Your account stays protected while inactive. Sign in again to securely resume.'}</small>
    </section>
  </main>;
}
