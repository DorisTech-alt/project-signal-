import { backendUrl, backendPublishableKey } from './backendConfig';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() || backendUrl;
export const supabaseProjectUrl = url;
export const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()) || (url === backendUrl ? backendPublishableKey : '');

function isUsableProjectUrl(value: string): boolean {
  if (!value || /YOUR_PROJECT_REF|REPLACE_ME|CHANGE_ME/i.test(value)) return false;
  try {
    const parsed = new URL(value);
    const secure = parsed.protocol === 'https:';
    const localDevelopment = parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
    return (secure || localDevelopment) && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isUsablePublishableKey(value: string): boolean {
  if (value.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role !== 'anon') return false;
    } catch { return false; }
  }
  return value.length >= 20 && !/REPLACE_ME|CHANGE_ME|YOUR_/i.test(value)
    && !value.startsWith('sb_secret_') && !value.startsWith('service_role_');
}

// Only a Supabase publishable/legacy anon key may be configured in the browser.
// Never add SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY here.
// Placeholder values in .env.example must not be mistaken for a connected backend.
export const isSupabaseConfigured = isUsableProjectUrl(url) && isUsablePublishableKey(publishableKey);
export const supabase = isSupabaseConfigured
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

// Recovery verifies in an isolated client so a failed password update cannot silently
// switch the visible account before the operation completes.
export function createRecoveryClient() {
  if (!isSupabaseConfigured) throw new Error('Account services are unavailable.');
  return createClient(url, publishableKey, { auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:'signal-recovery' } });
}

export function createPasswordCheckClient() {
  if (!isSupabaseConfigured) throw new Error('Account services are unavailable.');
  return createClient(url, publishableKey, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'signal-password-check'}});
}

// Preliminary password/OTP sessions never reach the persistent application client.
export function createAuthFlowClient(flow:string) {
 if(!isSupabaseConfigured)throw new Error('Account services are unavailable.');
 return createClient(url,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:`signal-${flow}`}});
}
