import { productAction } from './productApi';

export type WaitlistStatus = 'waiting' | 'invited' | 'accepted' | 'declined';

export type WaitlistSignup = {
  id: string;
  email: string;
  name: string | null;
  roleIntent: string;
  state: string | null;
  country: string;
  referralCode: string | null;
  status: WaitlistStatus;
  consentWaitlist: boolean;
  createdAt: string;
  invitedAt: string | null;
  acceptedAt: string | null;
};

export type WaitlistSignupUpdate = {
  id: string;
  status: WaitlistStatus;
  invitedAt: string | null;
  acceptedAt: string | null;
};

export type EarlyAccessPrivilegeType =
  | 'early_supporter'
  | 'priority_verification'
  | 'plus_trial_days'
  | 'boost_credit'
  | 'combined';

export type EarlyAccessGrant = {
  id: string;
  email: string | null;
  inviteCode: string;
  privilegeType: string;
  privilegeValue: Record<string, unknown>;
  status: string;
  expiresAt: string | null;
  grantedAt: string;
  redeemedAt: string | null;
};

export type GenerateGrantsInput = {
  privilegeType: EarlyAccessPrivilegeType;
  privilegeValue?: Record<string, unknown>;
  count?: number;
  email?: string | null;
  expiresAt?: string | null;
  inviteCode?: string | null;
};

const waitlistStatuses: WaitlistStatus[] = ['waiting', 'invited', 'accepted', 'declined'];
const privilegeTypes: EarlyAccessPrivilegeType[] = [
  'early_supporter',
  'priority_verification',
  'plus_trial_days',
  'boost_credit',
  'combined',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePrivilegeValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? { ...value } : {};
}

export function normalizeWaitlistStatus(value: unknown): WaitlistStatus {
  return typeof value === 'string' && waitlistStatuses.includes(value as WaitlistStatus)
    ? value as WaitlistStatus
    : 'waiting';
}

export function normalizeWaitlistSignup(raw: unknown): WaitlistSignup | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const email = text(raw.email);
  if (!id || !email) return null;
  return {
    id,
    email,
    name: text(raw.name) || null,
    roleIntent: text(raw.role_intent).toLowerCase() || 'regular',
    state: text(raw.state) || null,
    country: text(raw.country).toUpperCase() || 'NG',
    referralCode: text(raw.referral_code).toUpperCase() || null,
    status: normalizeWaitlistStatus(raw.status),
    consentWaitlist: raw.consent_waitlist === true,
    createdAt: text(raw.created_at),
    invitedAt: text(raw.invited_at) || null,
    acceptedAt: text(raw.accepted_at) || null,
  };
}

function rowsFrom(raw: unknown, key: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (isRecord(raw) && Array.isArray(raw[key])) return raw[key] as unknown[];
  return [];
}

export function normalizeWaitlistSignups(raw: unknown): WaitlistSignup[] {
  return rowsFrom(raw, 'signups')
    .map(normalizeWaitlistSignup)
    .filter((row): row is WaitlistSignup => Boolean(row));
}

export function normalizeEarlyAccessGrant(raw: unknown): EarlyAccessGrant | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const inviteCode = text(raw.invite_code).toUpperCase();
  if (!id || !inviteCode) return null;
  const email = text(raw.email).toLowerCase();
  return {
    id,
    email: email || null,
    inviteCode,
    privilegeType: text(raw.privilege_type).toLowerCase() || 'early_supporter',
    privilegeValue: normalizePrivilegeValue(raw.privilege_value),
    status: text(raw.status).toLowerCase() || 'active',
    expiresAt: text(raw.expires_at) || null,
    grantedAt: text(raw.granted_at),
    redeemedAt: text(raw.redeemed_at) || null,
  };
}

export function normalizeEarlyAccessGrants(raw: unknown): EarlyAccessGrant[] {
  return rowsFrom(raw, 'grants')
    .map(normalizeEarlyAccessGrant)
    .filter((row): row is EarlyAccessGrant => Boolean(row));
}

function spreadsheetSafe(value: unknown): string {
  const raw = value == null ? '' : String(value);
  if (/^\s*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw)) return `'${raw}`;
  return raw;
}

function csvCell(value: unknown): string {
  const safe = spreadsheetSafe(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildWaitlistCsv(rows: WaitlistSignup[]): string {
  const header = [
    'Email', 'Name', 'Role intent', 'State', 'Country', 'Referral code',
    'Status', 'Consent', 'Created at', 'Invited at', 'Accepted at',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push([
      row.email,
      row.name ?? '',
      row.roleIntent,
      row.state ?? '',
      row.country,
      row.referralCode ?? '',
      row.status,
      row.consentWaitlist ? 'Yes' : 'No',
      row.createdAt,
      row.invitedAt ?? '',
      row.acceptedAt ?? '',
    ].map(csvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function buildGenerateGrantsPayload(input: GenerateGrantsInput): Record<string, unknown> {
  if (!privilegeTypes.includes(input.privilegeType)) {
    throw new Error('Choose a listed privilege type.');
  }
  const rawCount = input.count == null ? 1 : Number(input.count);
  if (!Number.isFinite(rawCount) || Math.trunc(rawCount) !== rawCount || rawCount < 1 || rawCount > 50) {
    throw new Error('Generate between 1 and 50 invite codes.');
  }
  const count = Math.trunc(rawCount);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const inviteCode = typeof input.inviteCode === 'string' ? input.inviteCode.trim().toUpperCase() : '';
  if (count > 1 && email) throw new Error('Email-bound grants are generated one at a time.');
  if (count > 1 && inviteCode) throw new Error('Custom invite codes can only be generated one at a time.');
  if (email && (email.length < 5 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error('Enter a valid email address.');
  }
  if (inviteCode && (inviteCode.length < 6 || inviteCode.length > 40)) {
    throw new Error('Invite codes must be 6 to 40 characters.');
  }
  const payload: Record<string, unknown> = {
    action: 'generate_early_access_grants',
    privilegeType: input.privilegeType,
    privilegeValue: normalizePrivilegeValue(input.privilegeValue),
    count,
  };
  if (email) payload.email = email;
  if (inviteCode) payload.inviteCode = inviteCode;
  if (typeof input.expiresAt === 'string' && input.expiresAt.trim()) {
    const parsed = Date.parse(input.expiresAt);
    if (!Number.isFinite(parsed) || parsed <= Date.now()) {
      throw new Error('Choose a future expiry date and time.');
    }
    payload.expiresAt = new Date(parsed).toISOString();
  }
  return payload;
}

export async function getWaitlistSignups(status?: WaitlistStatus | ''): Promise<WaitlistSignup[]> {
  const payload: Record<string, unknown> = { action: 'get_waitlist_signups' };
  if (status) payload.status = status;
  const result = await productAction<{ data?: unknown }>(payload);
  return normalizeWaitlistSignups(result?.data);
}

export async function updateWaitlistSignup(id: string, status: WaitlistStatus): Promise<WaitlistSignupUpdate> {
  const signupId = String(id ?? '').trim();
  if (!signupId) throw new Error('Choose a waitlist signup.');
  if (!waitlistStatuses.includes(status)) throw new Error('Choose a listed waitlist status.');
  const result = await productAction<{ data?: unknown }>({
    action: 'update_waitlist_signup',
    id: signupId,
    status,
  });
  const data = isRecord(result?.data) ? result.data : {};
  return {
    id: text(data.id) || signupId,
    status: typeof data.status === 'string' ? normalizeWaitlistStatus(data.status) : status,
    invitedAt: text(data.invited_at) || null,
    acceptedAt: text(data.accepted_at) || null,
  };
}

export async function getEarlyAccessGrants(): Promise<EarlyAccessGrant[]> {
  const result = await productAction<{ data?: unknown }>({ action: 'get_early_access_grants' });
  return normalizeEarlyAccessGrants(result?.data);
}

export async function generateEarlyAccessGrants(input: GenerateGrantsInput): Promise<EarlyAccessGrant[]> {
  const payload = buildGenerateGrantsPayload(input);
  const count = Number(payload.count);
  const result = await productAction<{ data?: unknown }>(payload);
  const data = result?.data;
  const unconfirmed = () => new Error('The server did not confirm the generated invite codes. Please try again.');
  if (count > 1) {
    const rawRows = isRecord(data) && Array.isArray(data.grants) ? data.grants : null;
    if (!rawRows || rawRows.length !== count) throw unconfirmed();
    const grants = rawRows.map(normalizeEarlyAccessGrant);
    if (grants.some((grant) => !grant)) throw unconfirmed();
    return grants as EarlyAccessGrant[];
  }
  if (!isRecord(data) || !text(data.invite_code)) throw unconfirmed();
  const grant = normalizeEarlyAccessGrant(data);
  if (!grant) throw unconfirmed();
  return [grant];
}
