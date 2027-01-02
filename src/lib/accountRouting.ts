export type AccountView =
  | 'home'
  | 'profile'
  | 'visibility'
  | 'password'
  | 'verification'
  | 'billing'
  | 'earlyAccess'
  | 'security'
  | 'notifications'
  | 'appearance'
  | 'privacy'
  | 'trust'
  | 'about'
  | 'privacyPolicy';

export type AccountOrigin = 'settings' | 'notifications' | 'communities' | 'services';

export type VerificationIntent = {
  mode: 'identity' | 'work';
  category: 'individual' | 'artisan' | 'trader';
  occupation?: string;
  communityId?: string;
  communityName?: string;
};

export type AccountRoute = {
  view: AccountView;
  origin: AccountOrigin;
  intent: VerificationIntent | null;
};

export const HOME_ACCOUNT_ROUTE: AccountRoute = {
  view: 'home',
  origin: 'settings',
  intent: null,
};

const accountViews = new Set<AccountView>([
  'home', 'profile', 'visibility', 'password', 'verification', 'billing', 'earlyAccess',
  'security', 'notifications', 'appearance', 'privacy', 'trust',
  'about', 'privacyPolicy',
]);
const accountOrigins = new Set<AccountOrigin>(['settings', 'notifications', 'communities', 'services']);
const verificationModes = new Set<VerificationIntent['mode']>(['identity', 'work']);
const verificationCategories = new Set<VerificationIntent['category']>(['individual', 'artisan', 'trader']);

function verificationIntentFrom(value: unknown): VerificationIntent | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.mode !== 'string' || !verificationModes.has(raw.mode as VerificationIntent['mode'])) return null;
  if (typeof raw.category !== 'string' || !verificationCategories.has(raw.category as VerificationIntent['category'])) return null;
  const intent: VerificationIntent = {
    mode: raw.mode as VerificationIntent['mode'],
    category: raw.category as VerificationIntent['category'],
  };
  if (typeof raw.occupation === 'string' && raw.occupation.trim()) intent.occupation = raw.occupation.trim();
  if (typeof raw.communityId === 'string' && raw.communityId) intent.communityId = raw.communityId;
  if (typeof raw.communityName === 'string' && raw.communityName) intent.communityName = raw.communityName;
  return intent;
}

export function accountRouteFromState(state: unknown): AccountRoute {
  if (!state || typeof state !== 'object') return HOME_ACCOUNT_ROUTE;
  const candidate = (state as { accountRoute?: unknown }).accountRoute;
  if (!candidate || typeof candidate !== 'object') return HOME_ACCOUNT_ROUTE;
  const raw = candidate as Record<string, unknown>;
  if (typeof raw.view !== 'string' || !accountViews.has(raw.view as AccountView)) return HOME_ACCOUNT_ROUTE;
  const view = raw.view as AccountView;
  const origin = typeof raw.origin === 'string' && accountOrigins.has(raw.origin as AccountOrigin)
    ? raw.origin as AccountOrigin
    : 'settings';
  const intent = view === 'verification' ? verificationIntentFrom(raw.intent) : null;
  return { view, origin, intent };
}

export function accountBackLabel(route: AccountRoute): string {
  if (route.origin === 'notifications') return 'Back to Notifications';
  if (route.origin === 'communities') return 'Back to Communities';
  if (route.origin === 'services') return 'Back to Services';
  return 'Back to Settings';
}
