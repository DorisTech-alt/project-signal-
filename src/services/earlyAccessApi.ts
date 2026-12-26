import { supabase } from '../lib/supabase';

export type EarlyAccessPrivilege = 'early_supporter' | 'priority_verification' | 'plus_trial_days' | 'boost_credit';

export type EarlyAccessStatus = {
  isEarlySupporter: boolean;
  badge: string | null;
  priorityVerification: boolean;
  plusTrialUntil: string | null;
  boostCredits: number;
  privileges: EarlyAccessPrivilege[];
  redeemedPrivilegeTypes: string[];
  redeemedCount: number;
  expiresAt: string | null;
};

export type EarlyAccessAppliedGrant = { grantId: string | null; privilegeType: string };

export type EarlyAccessRedemption = EarlyAccessStatus & {
  redeemed: true;
  privilegeType: string;
  applied: Record<string, unknown>;
};

export type EarlyAccessAutoApply = EarlyAccessStatus & {
  applied: number;
  appliedGrants: EarlyAccessAppliedGrant[];
};

export type EarlyAccessErrorCode =
  | 'offline'
  | 'invalid_invite_code'
  | 'sign_in_required'
  | 'account_email_required'
  | 'invite_code_unavailable'
  | 'invite_already_redeemed'
  | 'invite_code_expired'
  | 'invite_email_mismatch'
  | 'unconfirmed'
  | 'unknown';

export class EarlyAccessError extends Error {
  readonly code: EarlyAccessErrorCode;

  constructor(code: EarlyAccessErrorCode, message: string) {
    super(message);
    this.name = 'EarlyAccessError';
    this.code = code;
  }
}

export type RpcResult = { data?: unknown; error?: unknown };
export type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult> | RpcResult;
};

const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
// One honest, non-technical message for every rejected invite code. Internal
// codes stay on the error object so callers can still branch on the reason.
export const INVITE_FAILURE_MESSAGE = "That invite code didn't work. Check and try again.";
export const INVITE_SUCCESS_MESSAGE = 'Your Early Supporter perks are active.';
const REDEEM_FALLBACK = INVITE_FAILURE_MESSAGE;
const STATUS_FALLBACK = "Couldn't load your early access status. Check your connection and try again.";
const APPLY_FALLBACK = "Couldn't check your early access grants. Please try again.";
const privilegeKeys: EarlyAccessPrivilege[] = ['early_supporter', 'priority_verification', 'plus_trial_days', 'boost_credit'];
const grantPrivilegeTypes = ['early_supporter', 'priority_verification', 'plus_trial_days', 'boost_credit', 'combined'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isoDateOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function finiteInt(value: unknown, min: number, max: number): number {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(numeric)) return min;
  return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    if (seen.size >= 50) break;
  }
  return [...seen];
}

export function emptyEarlyAccessStatus(): EarlyAccessStatus {
  return {
    isEarlySupporter: false,
    badge: null,
    priorityVerification: false,
    plusTrialUntil: null,
    boostCredits: 0,
    privileges: [],
    redeemedPrivilegeTypes: [],
    redeemedCount: 0,
    expiresAt: null,
  };
}

export function normalizeEarlyAccessStatus(raw: unknown): EarlyAccessStatus {
  if (!isRecord(raw)) return emptyEarlyAccessStatus();
  const isEarlySupporter = raw.is_early_supporter === true || raw.early_supporter === true;
  const badge = isEarlySupporter
    ? typeof raw.badge === 'string' && raw.badge.trim()
      ? raw.badge.trim().slice(0, 60)
      : 'Early Supporter'
    : null;
  const priorityVerification = raw.priority_verification === true;
  const plusTrialUntil = isoDateOrNull(raw.plus_trial_until);
  const boostCredits = finiteInt(raw.boost_credits, 0, 100);
  const listed = new Set(uniqueStrings(raw.privileges));
  if (isEarlySupporter) listed.add('early_supporter');
  if (priorityVerification) listed.add('priority_verification');
  if (plusTrialUntil && Date.parse(plusTrialUntil) > Date.now()) listed.add('plus_trial_days');
  if (boostCredits > 0) listed.add('boost_credit');
  const privileges = privilegeKeys.filter((key) => listed.has(key));
  const redeemedPrivilegeTypes = uniqueStrings(raw.redeemed_privilege_types)
    .filter((item) => grantPrivilegeTypes.includes(item));
  return {
    isEarlySupporter,
    badge,
    priorityVerification,
    plusTrialUntil,
    boostCredits,
    privileges,
    redeemedPrivilegeTypes,
    redeemedCount: finiteInt(raw.redeemed_count, 0, 1000000),
    expiresAt: isoDateOrNull(raw.expires_at),
  };
}

export function normalizeInviteCode(value: string): string {
  return String(value ?? '').trim().toUpperCase();
}

export function inviteCodeError(value: string): string | null {
  const code = normalizeInviteCode(value);
  if (!code) return 'Enter your invite code.';
  if (code.length < 6 || code.length > 40) return 'Invite codes must be 6 to 40 characters.';
  return null;
}

export function isEarlyAccessOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function errorText(cause: unknown, depth = 0): string {
  if (depth > 3) return '';
  if (typeof cause === 'string') return cause;
  if (!cause || typeof cause !== 'object') return cause instanceof Error ? cause.message : '';
  const parts: string[] = [];
  const record = cause as Record<string, unknown>;
  for (const key of ['message', 'details', 'hint', 'error_code', 'code', 'name']) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) parts.push(value);
  }
  if (record.cause) parts.push(errorText(record.cause, depth + 1));
  return parts.join(' ').toLowerCase();
}

function mapServerError(cause: unknown, fallback: string): EarlyAccessError {
  const text = errorText(cause);
  if (isEarlyAccessOffline() || /failed to fetch|networkerror|network request failed|load failed|offline|internet disconnected/.test(text)) {
    return new EarlyAccessError('offline', OFFLINE_MESSAGE);
  }
  const rules: Array<[string, EarlyAccessErrorCode, string]> = [
    ['invite_code_expired', 'invite_code_expired', INVITE_FAILURE_MESSAGE],
    ['invite_email_mismatch', 'invite_email_mismatch', INVITE_FAILURE_MESSAGE],
    ['invite_already_redeemed', 'invite_already_redeemed', INVITE_FAILURE_MESSAGE],
    ['invite_code_unavailable', 'invite_code_unavailable', INVITE_FAILURE_MESSAGE],
    ['invalid_invite_code', 'invalid_invite_code', INVITE_FAILURE_MESSAGE],
    ['sign_in_required', 'sign_in_required', 'Sign in to redeem an invite code.'],
    ['account_email_required', 'account_email_required', 'Your account needs an email address before you can redeem an invite code.'],
  ];
  for (const [token, code, message] of rules) {
    if (text.includes(token)) return new EarlyAccessError(code, message);
  }
  return new EarlyAccessError('unknown', fallback);
}

function resolveClient(rpc?: RpcClient): RpcClient {
  if (rpc) return rpc;
  if (!supabase) throw new EarlyAccessError('unknown', 'Online services are unavailable. Please try again later.');
  return supabase as unknown as RpcClient;
}

async function callRpc(client: RpcClient, fn: string, args: Record<string, unknown> | undefined, fallback: string): Promise<unknown> {
  if (isEarlyAccessOffline()) throw new EarlyAccessError('offline', OFFLINE_MESSAGE);
  let response: RpcResult | null | undefined;
  try {
    response = args ? await client.rpc(fn, args) : await client.rpc(fn);
  } catch (cause) {
    throw mapServerError(cause, fallback);
  }
  if (isRecord(response) && response.error) throw mapServerError(response.error, fallback);
  return isRecord(response) ? response.data : undefined;
}

export async function redeemEarlyAccess(rawCode: string, rpc?: RpcClient): Promise<EarlyAccessRedemption> {
  const invalid = inviteCodeError(rawCode);
  if (invalid) throw new EarlyAccessError('invalid_invite_code', invalid);
  if (isEarlyAccessOffline()) throw new EarlyAccessError('offline', OFFLINE_MESSAGE);
  const client = resolveClient(rpc);
  const data = await callRpc(client, 'redeem_early_access', {
    p_invite_code: normalizeInviteCode(rawCode),
  }, REDEEM_FALLBACK);
  if (!isRecord(data) || data.redeemed !== true || typeof data.privilege_type !== 'string' || !data.privilege_type.trim()) {
    throw new EarlyAccessError('unconfirmed', INVITE_FAILURE_MESSAGE);
  }
  return {
    ...normalizeEarlyAccessStatus(data),
    redeemed: true,
    privilegeType: data.privilege_type.trim(),
    applied: isRecord(data.applied) ? data.applied : {},
  };
}

export async function fetchMyEarlyAccessStatus(rpc?: RpcClient): Promise<EarlyAccessStatus> {
  if (isEarlyAccessOffline()) throw new EarlyAccessError('offline', OFFLINE_MESSAGE);
  const client = resolveClient(rpc);
  const data = await callRpc(client, 'get_my_early_access_status', undefined, STATUS_FALLBACK);
  return normalizeEarlyAccessStatus(data);
}

export async function applyEarlyAccessForCurrentUser(rpc?: RpcClient): Promise<EarlyAccessAutoApply> {
  if (isEarlyAccessOffline()) throw new EarlyAccessError('offline', OFFLINE_MESSAGE);
  const client = resolveClient(rpc);
  const data = await callRpc(client, 'apply_early_access_for_current_user', undefined, APPLY_FALLBACK);
  const status = normalizeEarlyAccessStatus(data);
  if (!isRecord(data)) return { ...status, applied: 0, appliedGrants: [] };
  const rawGrants = Array.isArray(data.applied_grants) ? data.applied_grants : [];
  const appliedGrants: EarlyAccessAppliedGrant[] = [];
  for (const entry of rawGrants) {
    if (!isRecord(entry) || typeof entry.privilege_type !== 'string' || !entry.privilege_type.trim()) continue;
    appliedGrants.push({
      grantId: typeof entry.grant_id === 'string' && entry.grant_id.trim() ? entry.grant_id.trim() : null,
      privilegeType: entry.privilege_type.trim(),
    });
    if (appliedGrants.length >= 500) break;
  }
  return {
    ...status,
    applied: finiteInt(data.applied, 0, 1000000),
    appliedGrants,
  };
}
