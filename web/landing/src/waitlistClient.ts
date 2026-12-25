import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { backendPublishableKey, backendUrl } from '../../../src/lib/backendConfig';

export type WaitlistRoleIntent = 'student' | 'regular' | 'provider' | 'news_reporter' | 'sponsor';

export type WaitlistTextField = 'email' | 'name' | 'state' | 'referralCode';

export type WaitlistField = WaitlistTextField | 'roleIntent' | 'country' | 'consent';

export type WaitlistFieldErrors = Partial<Record<WaitlistField, string>>;

export type WaitlistFormValues = {
  email: string;
  name: string;
  roleIntent: WaitlistRoleIntent;
  state: string;
  country: string;
  referralCode: string;
  consent: boolean;
};

export type WaitlistPayload = {
  email: string;
  name: string | null;
  roleIntent: WaitlistRoleIntent;
  state: string | null;
  country: string;
  referralCode: string | null;
  consent: boolean;
};

export type WaitlistResult = { status: 'joined' | 'already_on_waitlist' };

const roleIntents: WaitlistRoleIntent[] = ['student', 'regular', 'provider', 'news_reporter', 'sponsor'];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const WAITLIST_COUNTRIES = [
  { code: 'NG', name: 'Nigeria' },
  { code: 'GH', name: 'Ghana' },
  { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'BJ', name: 'Benin' },
  { code: 'CM', name: 'Cameroon' },
  { code: 'CI', name: "Côte d'Ivoire" },
  { code: 'SN', name: 'Senegal' },
  { code: 'EG', name: 'Egypt' },
  { code: 'ET', name: 'Ethiopia' },
  { code: 'RW', name: 'Rwanda' },
  { code: 'UG', name: 'Uganda' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'ZM', name: 'Zambia' },
  { code: 'ZW', name: 'Zimbabwe' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'IE', name: 'Ireland' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'AU', name: 'Australia' },
] as const;

export const WAITLIST_ROLES: { value: WaitlistRoleIntent; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'regular', label: 'Regular' },
  { value: 'provider', label: 'Provider/Business' },
  { value: 'news_reporter', label: 'News Reporter' },
  { value: 'sponsor', label: 'Sponsor/Benefactor' },
];

export function emptyWaitlistValues(referralCode = ''): WaitlistFormValues {
  return {
    email: '',
    name: '',
    roleIntent: 'regular',
    state: '',
    country: 'NG',
    referralCode,
    consent: false,
  };
}

export function validateWaitlistValues(values: WaitlistFormValues): WaitlistFieldErrors {
  const errors: WaitlistFieldErrors = {};
  const email = values.email.trim();
  const name = values.name.trim();
  const state = values.state.trim();
  const referralCode = values.referralCode.trim();

  if (!email) errors.email = 'Enter your email address.';
  else if (email.length > 254 || !emailPattern.test(email)) errors.email = 'Enter a valid email address.';

  if (name.length > 80) errors.name = 'Keep your name under 80 characters.';

  if (!roleIntents.includes(values.roleIntent)) errors.roleIntent = 'Choose the option that fits you best.';

  if (state && (state.length < 2 || state.length > 60)) errors.state = 'Enter a state or region between 2 and 60 characters.';

  if (!/^[A-Z]{2}$/.test(values.country)) errors.country = 'Choose your country.';

  if (referralCode && (referralCode.length < 2 || referralCode.length > 40)) {
    errors.referralCode = 'Referral codes are 2 to 40 characters.';
  }

  if (!values.consent) errors.consent = 'Please agree to be contacted about early access.';

  return errors;
}

export function buildWaitlistPayload(values: WaitlistFormValues): WaitlistPayload {
  const name = values.name.trim();
  const state = values.state.trim();
  const referralCode = values.referralCode.trim().toUpperCase();
  return {
    email: values.email.trim(),
    name: name ? name : null,
    roleIntent: values.roleIntent,
    state: state ? state : null,
    country: values.country,
    referralCode: referralCode ? referralCode : null,
    consent: values.consent,
  };
}

export class WaitlistError extends Error {
  readonly kind: 'field' | 'offline' | 'generic';
  readonly field?: WaitlistField;

  constructor(message: string, options: { kind?: 'field' | 'offline' | 'generic'; field?: WaitlistField } = {}) {
    super(message);
    this.name = 'WaitlistError';
    this.kind = options.kind ?? 'generic';
    this.field = options.field;
  }
}

const projectUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim() || backendUrl;
const publishableKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()
  || (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
) || (projectUrl === backendUrl ? backendPublishableKey : '');

let landingClient: SupabaseClient | null = null;

function getLandingClient(): SupabaseClient {
  if (!publishableKey) {
    throw new WaitlistError('The waitlist is unavailable right now. Try again later.');
  }
  if (!landingClient) {
    landingClient = createClient(projectUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return landingClient;
}

const serverFieldErrors: Array<[string, WaitlistField, string]> = [
  ['waitlist_consent_required', 'consent', 'Please agree to be contacted about early access.'],
  ['invalid_waitlist_email', 'email', 'Enter a valid email address.'],
  ['invalid_waitlist_name', 'name', 'Keep your name under 80 characters.'],
  ['invalid_waitlist_role', 'roleIntent', 'Choose the option that fits you best.'],
  ['invalid_waitlist_state', 'state', 'Enter a state or region between 2 and 60 characters.'],
  ['invalid_waitlist_country', 'country', 'Choose your country.'],
  ['invalid_waitlist_referral', 'referralCode', 'Referral codes are 2 to 40 characters.'],
];

function mapServerFailure(detail: string, offline: boolean): WaitlistError {
  if (offline) return new WaitlistError("You're offline. Check your connection and try again.", { kind: 'offline' });
  const lowered = detail.toLowerCase();
  for (const [code, field, message] of serverFieldErrors) {
    if (lowered.includes(code)) return new WaitlistError(message, { kind: 'field', field });
  }
  return new WaitlistError("We couldn't add you to the waitlist. Try again.", { kind: 'generic' });
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export async function joinEarlyAccessWaitlist(payload: WaitlistPayload): Promise<WaitlistResult> {
  if (isOffline()) {
    throw new WaitlistError("You're offline. Check your connection and try again.", { kind: 'offline' });
  }

  let response;
  try {
    response = await getLandingClient().rpc('join_waitlist', {
      p_email: payload.email,
      p_name: payload.name,
      p_role_intent: payload.roleIntent,
      p_state: payload.state,
      p_country: payload.country,
      p_referral_code: payload.referralCode,
      p_consent: payload.consent,
    });
  } catch (error) {
    if (error instanceof WaitlistError) throw error;
    if (isOffline()) {
      throw new WaitlistError("You're offline. Check your connection and try again.", { kind: 'offline' });
    }
    throw new WaitlistError("We couldn't reach the waitlist. Check your connection and try again.");
  }

  if (response.error) {
    const detail = [response.error.message, response.error.details, response.error.hint, response.error.code]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .join(' ');
    throw mapServerFailure(detail, isOffline());
  }

  const raw = Array.isArray(response.data) ? response.data[0] : response.data;
  const status = raw && typeof raw === 'object' && 'status' in raw
    ? String((raw as { status?: unknown }).status)
    : '';
  if (status === 'joined' || status === 'already_on_waitlist') {
    return { status };
  }
  throw new WaitlistError("We couldn't confirm your place on the waitlist. Try again.");
}
