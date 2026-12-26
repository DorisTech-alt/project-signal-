import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { deviceAccess } from './deviceAccess';

export function useAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (!supabase) { setLoading(false); setError('Account services are unavailable.'); return; }
    let revision = 0;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const stamp = ++revision;
      setError('');
      if (!session) { setUser(null); setLoading(false); return; }
      window.setTimeout(async () => {
        if (revision !== stamp) return;
        try {
          const verified = await deviceAccess(session, { action: 'status' });
          if (revision !== stamp) return;
          setUser(verified ? session.user : null);
          if (!verified) setError('Please sign in again to confirm your email.');
        } catch {
          if (revision === stamp) { setUser(null); setError('Could not check your account. Check your connection and try again.'); }
        } finally { if (revision === stamp) setLoading(false); }
      }, 0);
    });
    return () => { revision++; data.subscription.unsubscribe(); };
  }, []);
  const signOut = async () => {
    const result = await supabase?.auth.signOut({ scope:'local' });
    if (result?.error) setError('Could not sign out. Please try again.');
  };
  return { user, loading, error, offline, signOut };
}
