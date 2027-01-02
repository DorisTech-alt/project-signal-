import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function transpile(sourceText) {
  return ts.transpileModule(sourceText, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
}

function loadModule(path, modules, globals = {}) {
  const compiled = transpile(source(path));
  const mod = { exports: {} };
  const fakeRequire = (name) => {
    if (Object.prototype.hasOwnProperty.call(modules, name)) return modules[name];
    throw new Error(`Unexpected require "${name}" from ${path}`);
  };
  new Function('require', 'module', 'exports', 'React', compiled)(
    fakeRequire,
    mod,
    mod.exports,
    modules.react ?? {},
  );
  return { exports: mod.exports, ...globals };
}

function describeNode(node) {
  if (node == null || typeof node !== 'object') return String(node ?? '');
  if (Array.isArray(node)) return node.map(describeNode).join(' ');
  const type = typeof node.type === 'string' ? node.type : node.type?.name || 'Component';
  const className = node.props?.className ? ` .${String(node.props.className).trim().replace(/\s+/g, '.')}` : '';
  return `${type}${className} ${describeNode(node.props?.children)}`;
}

async function rejectsWith(promiseFactory, expected, message) {
  await assert.rejects(
    () => Promise.resolve().then(promiseFactory),
    (error) => {
      if (expected instanceof RegExp) return expected.test(String(error?.message ?? error));
      return error?.message === expected;
    },
    message,
  );
  checks++;
}

// ---------------------------------------------------------------------------
// Client redemption, status and auto-apply contract.
// ---------------------------------------------------------------------------
const apiSource = source('../src/services/earlyAccessApi.ts');
ok(apiSource.includes("INVITE_FAILURE_MESSAGE = \"That invite code didn't work. Check and try again.\""), 'Client API reports unconfirmed redemptions with one honest, non-technical message.');
const fakeRequests = [];
let rpcHandler = async () => ({ data: {}, error: null });
const fakeSupabase = {
  rpc: async (fn, args) => {
    fakeRequests.push({ fn, args });
    return rpcHandler(fn, args);
  },
};
const clientApi = loadModule('../src/services/earlyAccessApi.ts', {
  '../lib/supabase': { supabase: fakeSupabase },
}).exports;

const futureIso = new Date(Date.now() + 7 * 86400000).toISOString();
const futureDisplay = new Date(futureIso).toISOString();
const emptyStatus = clientApi.emptyEarlyAccessStatus();
eq(emptyStatus, {
  isEarlySupporter: false,
  badge: null,
  priorityVerification: false,
  plusTrialUntil: null,
  boostCredits: 0,
  privileges: [],
  redeemedPrivilegeTypes: [],
  redeemedCount: 0,
  expiresAt: null,
}, 'Empty early access status must be explicit and non-privileged.');
eq(clientApi.normalizeEarlyAccessStatus(null), emptyStatus, 'Malformed early access status normalizes to the empty state.');
eq(clientApi.normalizeEarlyAccessStatus([]), emptyStatus, 'Array status responses never grant privileges.');
eq(clientApi.normalizeEarlyAccessStatus({
  is_early_supporter: 'true',
  priority_verification: 1,
  boost_credits: 'not-a-number',
  privileges: ['unknown'],
}), {
  ...emptyStatus,
  privileges: [],
}, 'Privilege normalization must require strict booleans and numeric values.');

const normalized = clientApi.normalizeEarlyAccessStatus({
  is_early_supporter: true,
  badge: '  Early Supporter  ',
  priority_verification: true,
  plus_trial_until: futureIso,
  boost_credits: '3',
  privileges: ['boost_credit', 'bogus', 'boost_credit', 'early_supporter'],
  redeemed_privilege_types: ['combined', 'bogus', 'combined'],
  redeemed_count: 2,
  expires_at: '2027-01-01T00:00:00Z',
});
eq(normalized.isEarlySupporter, true, 'Badge flag is normalized from the server status.');
eq(normalized.badge, 'Early Supporter', 'Badge label is trimmed and bounded.');
eq(normalized.priorityVerification, true, 'Priority verification flag is preserved.');
eq(normalized.plusTrialUntil, futureDisplay, 'Plus trial date is normalized to ISO.');
eq(normalized.boostCredits, 3, 'Boost credits are parsed and clamped.');
eq(normalized.privileges, ['early_supporter', 'priority_verification', 'plus_trial_days', 'boost_credit'], 'Privilege list is derived from the server flags.');
eq(normalized.redeemedPrivilegeTypes, ['combined'], 'Unknown redeemed grant types are dropped.');
eq(normalized.redeemedCount, 2, 'Redeemed grant count is parsed.');
eq(normalized.expiresAt, '2027-01-01T00:00:00.000Z', 'Status expiry is normalized to ISO.');
const expiredTrial = clientApi.normalizeEarlyAccessStatus({
  plus_trial_until: '2020-01-01T00:00:00Z',
  boost_credits: 400,
});
ok(!expiredTrial.privileges.includes('plus_trial_days'), 'An expired Plus trial must not be listed as an active privilege.');
eq(expiredTrial.boostCredits, 100, 'Boost credits are clamped to the server range.');

eq(clientApi.normalizeInviteCode('  signal-ab12cd '), 'SIGNAL-AB12CD', 'Invite codes are trimmed and uppercased.');
eq(clientApi.inviteCodeError(''), 'Enter your invite code.', 'Empty invite codes are rejected.');
eq(clientApi.inviteCodeError('abc'), 'Invite codes must be 6 to 40 characters.', 'Short invite codes are rejected.');
eq(clientApi.inviteCodeError('A'.repeat(41)), 'Invite codes must be 6 to 40 characters.', 'Long invite codes are rejected.');
eq(clientApi.inviteCodeError(' signal-ok '), null, 'Valid invite codes pass local validation.');

// Redemption success, including the exact RPC name and argument object.
fakeRequests.length = 0;
rpcHandler = async (fn, args) => {
  eq(fn, 'redeem_early_access', 'Redemption must call redeem_early_access.');
  eq(args, { p_invite_code: 'SIGNAL-GOOD1234' }, 'Redemption must send the normalized p_invite_code argument only.');
  return {
    data: {
      redeemed: true,
      privilege_type: 'combined',
      applied: { boost_credits: 2, plus_trial_days: 14 },
      is_early_supporter: true,
      badge: 'Early Supporter',
      priority_verification: true,
      plus_trial_until: futureIso,
      boost_credits: 2,
      redeemed_privilege_types: ['combined'],
      redeemed_count: 1,
    },
    error: null,
  };
};
const redeemed = await clientApi.redeemEarlyAccess('  signal-good1234 ', fakeSupabase);
eq(fakeRequests.length, 1, 'Redemption sends one canonical RPC request.');
eq(redeemed.redeemed, true, 'Confirmed redemption is marked redeemed.');
eq(redeemed.privilegeType, 'combined', 'Confirmed redemption reports the privilege type.');
eq(redeemed.applied, { boost_credits: 2, plus_trial_days: 14 }, 'Confirmed redemption keeps the server-applied summary.');
ok(redeemed.isEarlySupporter && redeemed.priorityVerification && redeemed.boostCredits === 2, 'Confirmed redemption surfaces the server privileges.');
ok(redeemed.privileges.includes('plus_trial_days'), 'Confirmed redemption surfaces the active Plus trial.');

// Default client path (no explicit RPC argument) still uses Supabase RPC.
fakeRequests.length = 0;
rpcHandler = async () => ({ data: { redeemed: true, privilege_type: 'early_supporter', is_early_supporter: true }, error: null });
const defaultRedeemed = await clientApi.redeemEarlyAccess('SIGNAL-DEFAULT1');
eq(fakeRequests[0], { fn: 'redeem_early_access', args: { p_invite_code: 'SIGNAL-DEFAULT1' } }, 'Default redemption uses the shared Supabase client.');
eq(defaultRedeemed.isEarlySupporter, true, 'Default client redemption normalizes the status.');

for (const [label, data] of [
  ['null payload', null],
  ['empty object', {}],
  ['empty privilege type', { redeemed: true, privilege_type: '   ' }],
  ['missing redeemed flag', { privilege_type: 'early_supporter' }],
]) {
  rpcHandler = async () => ({ data, error: null });
  await assert.rejects(
    () => clientApi.redeemEarlyAccess('SIGNAL-MALFORM1', fakeSupabase),
    (error) => error?.code === 'unconfirmed' && error.message === "That invite code didn't work. Check and try again.",
    `Malformed redemption (${label}) must not unlock anything.`,
  );
  checks++;
}
eq(clientApi.isEarlyAccessOffline(), false, 'Online state is detected by default.');

// Server error mapping for every required invite error code.
const errorMappings = [
  ['invite_code_expired', 'invite_code_expired', "That invite code didn't work. Check and try again."],
  ['invite_email_mismatch', 'invite_email_mismatch', "That invite code didn't work. Check and try again."],
  ['invite_already_redeemed', 'invite_already_redeemed', "That invite code didn't work. Check and try again."],
  ['invite_code_unavailable', 'invite_code_unavailable', "That invite code didn't work. Check and try again."],
  ['invalid_invite_code', 'invalid_invite_code', "That invite code didn't work. Check and try again."],
  ['sign_in_required', 'sign_in_required', 'Sign in to redeem an invite code.'],
  ['account_email_required', 'account_email_required', 'Your account needs an email address before you can redeem an invite code.'],
];
for (const [serverToken, code, message] of errorMappings) {
  rpcHandler = async () => ({ data: null, error: { message: serverToken, code: 'P0001', details: null, hint: null } });
  await assert.rejects(
    () => clientApi.redeemEarlyAccess('SIGNAL-ERROR123', fakeSupabase),
    (error) => error?.name === 'EarlyAccessError' && error.code === code && error.message === message,
    `Server error ${serverToken} must map to ${code}.`,
  );
  checks++;
}
ok(!/server|device|RPC|backend/i.test(`${clientApi.INVITE_FAILURE_MESSAGE} ${clientApi.INVITE_SUCCESS_MESSAGE}`), 'Visible Early Access invite copy must never expose technical words.');

rpcHandler = async () => { throw new Error('Failed to fetch'); };
await assert.rejects(
  () => clientApi.redeemEarlyAccess('SIGNAL-NETWORK1', fakeSupabase),
  (error) => error?.code === 'offline' && error.message === "You're offline. Check your connection and try again.",
  'Network failures map to the offline message.',
);
checks++;
rpcHandler = async () => ({ data: null, error: { message: 'something unexpected' } });
await assert.rejects(
  () => clientApi.redeemEarlyAccess('SIGNAL-UNKNOWN1', fakeSupabase),
  (error) => error?.code === 'unknown' && error.message === "That invite code didn't work. Check and try again.",
  'Unrecognized redemption failures use the friendly fallback.',
);
checks++;

// Status reads normalize malformed responses and recoverable errors.
fakeRequests.length = 0;
rpcHandler = async (fn, args) => {
  eq(fn, 'get_my_early_access_status', 'Status must be read from get_my_early_access_status.');
  eq(args, undefined, 'Status RPC takes no browser arguments.');
  return { data: { is_early_supporter: true, priority_verification: false, boost_credits: 1 }, error: null };
};
const status = await clientApi.fetchMyEarlyAccessStatus(fakeSupabase);
ok(status.isEarlySupporter && status.boostCredits === 1, 'Status RPC response is normalized.');
rpcHandler = async () => ({ data: null, error: null });
eq(await clientApi.fetchMyEarlyAccessStatus(fakeSupabase), emptyStatus, 'Malformed status responses normalize to empty.');
rpcHandler = async () => ({ data: null, error: { message: 'backend down' } });
await assert.rejects(
  () => clientApi.fetchMyEarlyAccessStatus(fakeSupabase),
  (error) => error?.code === 'unknown' && error.message === "Couldn't load your early access status. Check your connection and try again.",
  'Status errors use the friendly status fallback.',
);
checks++;

// Auto-apply contract.
rpcHandler = async (fn, args) => {
  eq(fn, 'apply_early_access_for_current_user', 'Auto-apply must call apply_early_access_for_current_user.');
  eq(args, undefined, 'Auto-apply RPC takes no browser arguments.');
  return {
    data: {
      applied: 2,
      applied_grants: [
        { grant_id: 'grant-1', privilege_type: 'early_supporter' },
        { grant_id: '  ', privilege_type: 'combined' },
        { privilege_type: '   ' },
        'bad-entry',
        null,
      ],
      is_early_supporter: true,
      priority_verification: true,
    },
    error: null,
  };
};
const applied = await clientApi.applyEarlyAccessForCurrentUser(fakeSupabase);
eq(applied.applied, 2, 'Auto-apply returns the server-applied count.');
eq(applied.appliedGrants, [
  { grantId: 'grant-1', privilegeType: 'early_supporter' },
  { grantId: null, privilegeType: 'combined' },
], 'Auto-apply filters malformed grant rows.');
eq(applied.priorityVerification, true, 'Auto-apply surfaces the refreshed server status.');
rpcHandler = async () => ({ data: null, error: null });
eq(await clientApi.applyEarlyAccessForCurrentUser(fakeSupabase), {
  ...emptyStatus,
  applied: 0,
  appliedGrants: [],
}, 'Malformed auto-apply responses are non-granting.');
rpcHandler = async () => ({ data: null, error: { message: 'apply failed' } });
await assert.rejects(
  () => clientApi.applyEarlyAccessForCurrentUser(fakeSupabase),
  (error) => error?.message === "Couldn't check your early access grants. Please try again.",
  'Auto-apply errors are surfaced for callers to ignore safely.',
);
checks++;

// Offline short-circuit prevents any RPC from being sent.
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
try {
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  let offlineRpcCalls = 0;
  const offlineRpc = { rpc: async () => { offlineRpcCalls++; return { data: {}, error: null }; } };
  eq(clientApi.isEarlyAccessOffline(), true, 'Offline navigation state is detected.');
  await assert.rejects(
    () => clientApi.redeemEarlyAccess('SIGNAL-OFFLINE1', offlineRpc),
    (error) => error?.code === 'offline' && error.message === "You're offline. Check your connection and try again.",
    'Offline redemption is rejected before any RPC.',
  );
  await assert.rejects(
    () => clientApi.fetchMyEarlyAccessStatus(offlineRpc),
    (error) => error?.code === 'offline',
    'Offline status reads are rejected.',
  );
  await assert.rejects(
    () => clientApi.applyEarlyAccessForCurrentUser(offlineRpc),
    (error) => error?.code === 'offline',
    'Offline auto-apply is rejected.',
  );
  await assert.rejects(
    () => clientApi.redeemEarlyAccess('abc', offlineRpc),
    (error) => error?.code === 'invalid_invite_code',
    'Local validation still runs before the offline check.',
  );
  eq(offlineRpcCalls, 0, 'Offline short-circuit never calls the RPC client.');
  checks += 4;
} finally {
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  else delete globalThis.navigator;
}

// No client-side persistence or unlock surface in the Early Access modules.
for (const [name, text] of [
  ['earlyAccessApi.ts', apiSource],
  ['EarlyAccessPanel.tsx', source('../src/components/EarlyAccessPanel.tsx')],
  ['earlyAccessAdminApi.ts', source('../web/admin/src/services/earlyAccessAdminApi.ts')],
]) {
  ok(!/localStorage|sessionStorage|document\.cookie/.test(text), `${name} must not persist or unlock Early Access state locally.`);
}

// ---------------------------------------------------------------------------
// Admin API normalizers, CSV export, grant payloads and product-api wrappers.
// ---------------------------------------------------------------------------
const adminCalls = [];
let adminResponder = async () => ({ data: {} });
const adminApi = loadModule('../web/admin/src/services/earlyAccessAdminApi.ts', {
  './productApi': {
    productAction: async (payload) => {
      adminCalls.push(payload);
      return adminResponder(payload);
    },
  },
}).exports;

eq(adminApi.normalizeWaitlistStatus('invited'), 'invited', 'Known waitlist statuses survive normalization.');
eq(adminApi.normalizeWaitlistStatus('accepted'), 'accepted', 'Accepted status survives normalization.');
eq(adminApi.normalizeWaitlistStatus('unexpected'), 'waiting', 'Unknown waitlist statuses default to waiting.');

const rawSignup = {
  id: ' 11111111-1111-4111-8111-111111111111 ',
  email: ' Ada@Example.INVALID ',
  name: ' Ada Okafor ',
  role_intent: 'STUDENT',
  state: ' Lagos ',
  country: 'ng',
  referral_code: ' signal-ref1 ',
  status: 'invited',
  consent_waitlist: true,
  created_at: '2026-12-25T10:00:00Z',
  invited_at: '2026-12-25T11:00:00Z',
  accepted_at: null,
};
const normalizedSignup = adminApi.normalizeWaitlistSignup(rawSignup);
eq(normalizedSignup, {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'Ada@Example.INVALID',
  name: 'Ada Okafor',
  roleIntent: 'student',
  state: 'Lagos',
  country: 'NG',
  referralCode: 'SIGNAL-REF1',
  status: 'invited',
  consentWaitlist: true,
  createdAt: '2026-12-25T10:00:00Z',
  invitedAt: '2026-12-25T11:00:00Z',
  acceptedAt: null,
}, 'Waitlist rows normalize server field names safely.');
eq(adminApi.normalizeWaitlistSignup({ id: '', email: 'a@b.co' }), null, 'Waitlist rows need an id.');
eq(adminApi.normalizeWaitlistSignup({ id: 'x', email: '' }), null, 'Waitlist rows need an email.');
eq(adminApi.normalizeWaitlistSignups({ signups: [rawSignup, null, { id: 'only-id' }] }).length, 1, 'Malformed waitlist rows are dropped.');
eq(adminApi.normalizeWaitlistSignups({ roles: ['admin'], aal: 'aal2' }), [], 'Generic product-api fixtures normalize to an empty waitlist.');
eq(adminApi.normalizeWaitlistSignups([rawSignup]).length, 1, 'Raw arrays also normalize.');

const rawGrant = {
  id: ' 22222222-2222-4222-8222-222222222222 ',
  email: ' Early@Example.INVALID ',
  invite_code: ' signal-custom1 ',
  privilege_type: 'COMBINED',
  privilege_value: { early_supporter: true },
  status: 'ACTIVE',
  expires_at: '2027-01-01T00:00:00Z',
  granted_at: '2026-12-25T10:00:00Z',
  redeemed_at: null,
};
eq(adminApi.normalizeEarlyAccessGrant(rawGrant), {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'early@example.invalid',
  inviteCode: 'SIGNAL-CUSTOM1',
  privilegeType: 'combined',
  privilegeValue: { early_supporter: true },
  status: 'active',
  expiresAt: '2027-01-01T00:00:00Z',
  grantedAt: '2026-12-25T10:00:00Z',
  redeemedAt: null,
}, 'Grant rows normalize code casing and email casing.');
eq(adminApi.normalizeEarlyAccessGrant({ id: 'x' }), null, 'Grants without an invite code are dropped.');
eq(adminApi.normalizeEarlyAccessGrants({ grants: [rawGrant, { id: 'bad' }] }).length, 1, 'Malformed grant rows are dropped.');
eq(adminApi.normalizeEarlyAccessGrants({ roles: [] }), [], 'Generic fixtures normalize to an empty grant list.');

const csvRows = [
  {
    id: '1', email: 'ada@example.invalid', name: 'Ada "The" Okafor', roleIntent: 'student', state: 'Lagos', country: 'NG',
    referralCode: 'SIGNAL-REF1', status: 'invited', consentWaitlist: true,
    createdAt: '2026-12-25T10:00:00Z', invitedAt: '2026-12-25T11:00:00Z', acceptedAt: null,
  },
  {
    id: '2', email: 'formula@example.invalid', name: '=HYPERLINK("http://evil","click")', roleIntent: 'regular', state: '+Lagos', country: 'NG',
    referralCode: '-CODE', status: 'waiting', consentWaitlist: false,
    createdAt: '2026-12-25T10:05:00Z', invitedAt: null, acceptedAt: null,
  },
  {
    id: '3', email: 'spaced@example.invalid', name: '  =SUM(A1)', roleIntent: '@admin', state: '\tdanger', country: 'NG',
    referralCode: 'normal', status: 'waiting', consentWaitlist: true,
    createdAt: '2026-12-25T10:06:00Z', invitedAt: null, acceptedAt: null,
  },
];
const csv = adminApi.buildWaitlistCsv(csvRows);
const csvLines = csv.split('\r\n');
eq(csvLines[0], 'Email,Name,Role intent,State,Country,Referral code,Status,Consent,Created at,Invited at,Accepted at', 'CSV header lists every waitlist column.');
eq(csvLines.length, 5, 'CSV uses CRLF rows with a trailing newline.');
ok(csvLines[1].includes('"Ada ""The"" Okafor"'), 'CSV quotes names containing quotes.');
ok(csvLines[1].includes('ada@example.invalid,') && csvLines[1].endsWith(',Yes,2026-12-25T10:00:00Z,2026-12-25T11:00:00Z,'), 'CSV exports waitlist fields and timestamps.');
ok(csvLines[2].includes('"\'=HYPERLINK(""http://evil"",""click"")"'), 'CSV neutralizes formula names before quoting.');
ok(csvLines[2].includes("'+Lagos") && csvLines[2].includes("'-CODE"), 'CSV neutralizes formula states and referral codes.');
ok(csvLines[3].includes("'  =SUM(A1)") && csvLines[3].includes("'@admin") && csvLines[3].includes("'\tdanger"), 'CSV neutralizes leading whitespace, control characters and @ formulas.');
ok(!csvLines.slice(1).some((line) => /(^|,)"?[=+\-@]/.test(line) || /(^|,)"?\t/.test(line)), 'No exported waitlist cell begins with an executable spreadsheet formula.');
eq(adminApi.buildWaitlistCsv([]), 'Email,Name,Role intent,State,Country,Referral code,Status,Consent,Created at,Invited at,Accepted at\r\n', 'Empty waitlist export still contains a safe header.');

const defaultPayload = adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter' });
eq(defaultPayload, {
  action: 'generate_early_access_grants',
  privilegeType: 'early_supporter',
  privilegeValue: {},
  count: 1,
}, 'Grant payload defaults to one open Early Supporter code.');
const boundPayload = adminApi.buildGenerateGrantsPayload({
  privilegeType: 'plus_trial_days',
  privilegeValue: { days: 21 },
  count: 1,
  email: ' Early.User@Example.INVALID ',
  inviteCode: ' signal-custom1 ',
  expiresAt: '2030-01-02T03:04:00Z',
});
eq(boundPayload, {
  action: 'generate_early_access_grants',
  privilegeType: 'plus_trial_days',
  privilegeValue: { days: 21 },
  count: 1,
  email: 'early.user@example.invalid',
  inviteCode: 'SIGNAL-CUSTOM1',
  expiresAt: '2030-01-02T03:04:00.000Z',
}, 'Email-bound grant payload normalizes email, code and expiry.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'bogus' }), /Choose a listed privilege type/, 'Unknown privilege types are rejected.');
for (const count of [0, -1, 51, 1.5, 'not-a-number']) {
  await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', count }), /Generate between 1 and 50 invite codes/, `Invalid grant count ${String(count)} is rejected.`);
}
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', count: 2, email: 'ada@example.invalid' }), /Email-bound grants are generated one at a time/, 'Bulk grants cannot be email-bound.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', count: 2, inviteCode: 'SIGNAL-ABCD' }), /Custom invite codes can only be generated one at a time/, 'Bulk grants cannot use custom codes.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', email: 'not-an-email' }), /Enter a valid email address/, 'Invalid grant emails are rejected.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', inviteCode: 'ABC' }), /Invite codes must be 6 to 40 characters/, 'Short custom codes are rejected.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', expiresAt: '2000-01-01T00:00:00Z' }), /Choose a future expiry date and time/, 'Past grant expiries are rejected.');
await rejectsWith(() => adminApi.buildGenerateGrantsPayload({ privilegeType: 'early_supporter', expiresAt: 'not-a-date' }), /Choose a future expiry date and time/, 'Malformed grant expiries are rejected.');

adminCalls.length = 0;
adminResponder = async () => ({ data: { signups: [rawSignup] } });
const signups = await adminApi.getWaitlistSignups('waiting');
eq(adminCalls[0], { action: 'get_waitlist_signups', status: 'waiting' }, 'Waitlist filter sends the exact status argument.');
eq(signups.length, 1, 'Waitlist rows are returned.');
adminCalls.length = 0;
adminResponder = async () => ({ data: { roles: ['admin'] } });
eq(await adminApi.getWaitlistSignups(), [], 'Missing signup arrays default to an empty list.');
eq(adminCalls[0], { action: 'get_waitlist_signups' }, 'Unfiltered waitlist requests omit status.');
adminCalls.length = 0;
adminResponder = async () => ({ data: { id: 'signup-1', status: 'accepted', invited_at: '2026-12-25T11:00:00Z', accepted_at: '2026-12-25T12:00:00Z' } });
const updated = await adminApi.updateWaitlistSignup(' signup-1 ', 'accepted');
eq(adminCalls[0], { action: 'update_waitlist_signup', id: 'signup-1', status: 'accepted' }, 'Status updates send the exact id and status.');
eq(updated, { id: 'signup-1', status: 'accepted', invitedAt: '2026-12-25T11:00:00Z', acceptedAt: '2026-12-25T12:00:00Z' }, 'Status update timestamps are normalized.');
adminCalls.length = 0;
await rejectsWith(() => adminApi.updateWaitlistSignup('', 'invited'), /Choose a waitlist signup/, 'Status updates require a signup id.');
await rejectsWith(() => adminApi.updateWaitlistSignup('signup-1', 'bogus'), /Choose a listed waitlist status/, 'Status updates require a listed status.');
eq(adminCalls.length, 0, 'Invalid status updates never reach the server.');

adminCalls.length = 0;
adminResponder = async () => ({ data: { grants: [rawGrant] } });
eq((await adminApi.getEarlyAccessGrants()).length, 1, 'Grant rows are returned.');
eq(adminCalls[0], { action: 'get_early_access_grants' }, 'Grant list uses get_early_access_grants.');
adminResponder = async () => ({ data: {} });
eq(await adminApi.getEarlyAccessGrants(), [], 'Missing grant arrays default to an empty list.');

adminCalls.length = 0;
adminResponder = async () => ({ data: { ...rawGrant, invite_code: 'signal-single1' } });
const singleGrant = await adminApi.generateEarlyAccessGrants({ privilegeType: 'early_supporter' });
eq(adminCalls[0], {
  action: 'generate_early_access_grants',
  privilegeType: 'early_supporter',
  privilegeValue: {},
  count: 1,
}, 'Single grant generation sends the canonical payload.');
eq(singleGrant[0].inviteCode, 'SIGNAL-SINGLE1', 'Single generated grant is confirmed and normalized.');
for (const malformed of [{}, { id: 'g1' }, null]) {
  adminResponder = async () => ({ data: malformed });
  await rejectsWith(
    () => adminApi.generateEarlyAccessGrants({ privilegeType: 'early_supporter' }),
    'We could not confirm the generated invite codes. Please try again.',
    'Malformed single-grant responses are rejected.',
  );
}
adminCalls.length = 0;
adminResponder = async (payload) => ({
  data: {
    grants: Array.from({ length: payload.count }, (_, index) => ({
      ...rawGrant,
      id: `grant-${index + 1}`,
      invite_code: `SIGNAL-BULK${index + 1}`,
    })),
  },
});
const bulk = await adminApi.generateEarlyAccessGrants({
  privilegeType: 'combined',
  privilegeValue: { early_supporter: true, priority_verification: true, plus_trial_days: 10, boost_credits: 3 },
  count: 2,
});
eq(adminCalls[0], {
  action: 'generate_early_access_grants',
  privilegeType: 'combined',
  privilegeValue: { early_supporter: true, priority_verification: true, plus_trial_days: 10, boost_credits: 3 },
  count: 2,
}, 'Bulk grant payload omits email and custom code.');
eq(bulk.map((grant) => grant.inviteCode), ['SIGNAL-BULK1', 'SIGNAL-BULK2'], 'Bulk generated grants are returned in order.');
adminResponder = async () => ({ data: { grants: [{ ...rawGrant, id: 'only-one' }] } });
await rejectsWith(
  () => adminApi.generateEarlyAccessGrants({ privilegeType: 'early_supporter', count: 2 }),
  'We could not confirm the generated invite codes. Please try again.',
  'Bulk grant responses must match the requested count.',
);
adminResponder = async () => ({ data: { grants: 'nope' } });
await rejectsWith(
  () => adminApi.generateEarlyAccessGrants({ privilegeType: 'early_supporter', count: 2 }),
  'We could not confirm the generated invite codes. Please try again.',
  'Bulk grant responses must contain a grant array.',
);
adminCalls.length = 0;
await rejectsWith(
  () => adminApi.generateEarlyAccessGrants({ privilegeType: 'early_supporter', count: 2, email: 'ada@example.invalid' }),
  /Email-bound grants are generated one at a time/,
  'Invalid bulk input is rejected before calling product-api.',
);
eq(adminCalls.length, 0, 'Invalid grant generation never reaches the server.');
adminResponder = async () => { throw new Error('Administrator access with two-step verification is required to manage the waitlist.'); };
await rejectsWith(
  () => adminApi.getWaitlistSignups('waiting'),
  'Administrator access with two-step verification is required to manage the waitlist.',
  'Product API access errors propagate with their friendly message.',
);

// ---------------------------------------------------------------------------
// Early Supporter badge rendering.
// ---------------------------------------------------------------------------
const ReactForRender = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
};
const badgeModule = loadModule('../src/components/EarlySupporterBadge.tsx', {
  react: ReactForRender,
  'lucide-react': { BadgeCheck: function BadgeCheck() { return null; } },
  '../styles/early-access.css': {},
}).exports;
const fullBadge = badgeModule.default({});
const compactBadge = badgeModule.default({ compact: true });
ok(describeNode(fullBadge).includes('Early Supporter'), 'Full badge renders the server-supported label.');
ok(fullBadge.props.className === 'early-supporter-badge', 'Full badge uses the base token-driven class.');
ok(fullBadge.props.children[0].props.size === 15, 'Full badge uses the larger icon size.');
ok(compactBadge.props.className === 'early-supporter-badge is-compact', 'Compact badge adds the compact class.');
ok(compactBadge.props.children[0].props.size === 13, 'Compact badge uses the smaller icon size.');
ok(fullBadge.props['data-early-supporter-badge'] === true, 'Badge exposes a stable marker for UI placement checks.');

// ---------------------------------------------------------------------------
// Web-only admin panel guard and render markers.
// ---------------------------------------------------------------------------
let panelPlatform = 'web';
let panelAndroid = false;
let panelServiceCalls = [];
let panelEffects = [];
const ReactForPanel = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  useEffect: (effect) => { panelEffects.push(effect); },
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: (initial) => ({ current: initial }),
};
const panelModule = loadModule('../web/admin/src/components/EarlyAccessAdminPanel.tsx', {
  react: ReactForPanel,
  '@capacitor/core': { Capacitor: { getPlatform: () => panelPlatform } },
  '../lib/deviceNotifications': { isAndroidDevice: () => panelAndroid },
  '../lib/presentation': { formatStatus: (value) => value },
  '../services/earlyAccessAdminApi': {
    buildWaitlistCsv: () => '',
    getWaitlistSignups: async (status) => { panelServiceCalls.push(['signups', status]); return []; },
    getEarlyAccessGrants: async () => { panelServiceCalls.push(['grants']); return []; },
    updateWaitlistSignup: async () => { panelServiceCalls.push(['update']); return {}; },
    generateEarlyAccessGrants: async () => { panelServiceCalls.push(['generate']); return []; },
  },
  '../styles/early-access.css': {},
  'lucide-react': { Download: function Download() {}, RefreshCw: function RefreshCw() {}, ShieldCheck: function ShieldCheck() {} },
}).exports;

async function renderAdminPanel(roles, aal) {
  panelServiceCalls = [];
  panelEffects = [];
  const output = panelModule.default({ roles, aal });
  for (const effect of panelEffects) effect();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  return output;
}

let panelOutput = await renderAdminPanel(['admin'], 'aal2');
ok(panelOutput !== null, 'Web administrator with AAL2 sees the Early Access admin panel.');
ok(panelServiceCalls.some((call) => call[0] === 'signups') && panelServiceCalls.some((call) => call[0] === 'grants'), 'Allowed admin load reads waitlist and grants.');
const panelTree = describeNode(panelOutput);
for (const marker of ['Early Access waitlist and invites', 'Early Access waitlist', 'Generate Early Access invite codes', 'Refresh Early Access tools']) {
  ok(panelTree.includes(marker), `Admin panel renders: ${marker}`);
}
panelServiceCalls = [];
ok(await renderAdminPanel(['moderator'], 'aal2') === null, 'Non-admin staff never see the waitlist admin panel.');
eq(panelServiceCalls, [], 'Non-admin staff never load waitlist data.');
ok(await renderAdminPanel(['admin'], 'aal1') === null, 'Admin without AAL2 never sees the waitlist admin panel.');
eq(panelServiceCalls, [], 'AAL1 admins never load waitlist data.');
panelPlatform = 'android';
panelAndroid = true;
ok(await renderAdminPanel(['admin'], 'aal2') === null, 'The Android APK never renders the waitlist admin panel.');
eq(panelServiceCalls, [], 'Android never loads waitlist admin data.');
panelPlatform = 'web';
panelAndroid = true;
ok(await renderAdminPanel(['admin'], 'aal2') === null, 'Android device detection also hides the admin panel.');
eq(panelServiceCalls, [], 'Detected Android devices never load waitlist admin data.');
panelPlatform = 'ios';
panelAndroid = false;
ok(await renderAdminPanel(['admin'], 'aal2') === null, 'Non-web platforms never render the admin panel.');
panelPlatform = 'web';

// Panel and integration guardrails in source.
panelOutput = await renderAdminPanel(['admin'], 'aal2');
ok(describeNode(panelOutput).includes('Export waitlist CSV') || describeNode(panelOutput).includes('Generate invite code'), 'Admin panel exposes waitlist and grant controls.');
const adminPanelSource = source('../web/admin/src/components/EarlyAccessAdminPanel.tsx');
for (const marker of [
  "!isAndroidDevice() && Capacitor.getPlatform() === 'web'",
  "roles.includes('admin')",
  "aal === 'aal2'",
  'Export waitlist CSV', 'Generate invite code', 'Generate invite codes', 'Generating…',
  'early-admin-privilege-type', 'early-admin-plus-days', 'early-admin-boost-credits', 'early-admin-count',
  'early-admin-email', 'early-admin-custom-code', 'early-admin-expires',
  "privilegeType === 'combined'", 'early_supporter: true', 'priority_verification: true',
]) ok(adminPanelSource.includes(marker), `Admin panel source marker: ${marker}`);
ok(!/fake|simulate|purchase|localStorage/i.test(adminPanelSource), 'Admin panel never simulates purchases or persists unlocks locally.');

const adminConsoleSource = source('../web/admin/src/components/AdminConsole.tsx');
ok(adminConsoleSource.includes("import EarlyAccessAdminPanel from './EarlyAccessAdminPanel'") && adminConsoleSource.includes('<EarlyAccessAdminPanel roles={roles} aal={aal}/>'), 'AdminConsole wires the web-only Early Access panel inside the admin tools.');
ok(adminConsoleSource.indexOf('<EarlyAccessAdminPanel roles={roles} aal={aal}/>') > adminConsoleSource.indexOf("roles.includes('admin')&&<>"), 'Early Access admin panel stays gated behind the admin role branch.');
ok(adminConsoleSource.includes('if(isAndroidDevice()||'), 'The staff console remains hidden on Android.');

// App integration markers.
const billingSource = source('../src/components/BillingScreen.tsx');
ok(!billingSource.includes('EarlyAccessPanel') && !billingSource.includes('early-access-panel') && billingSource.includes('Your plan') && billingSource.includes('Billing period'), 'Plan & Billing stays focused on plans and billing without embedding the Early Access panel.');
const accountSectionsSource = source('../src/components/AccountSections.tsx');
ok(accountSectionsSource.includes("import EarlyAccessPanel from './EarlyAccessPanel'") && accountSectionsSource.includes("view === 'earlyAccess' && <EarlyAccessPanel />") && accountSectionsSource.includes("earlyAccess: 'Early Access'") && accountSectionsSource.includes("title: 'Early Access'") && accountSectionsSource.includes("view: 'earlyAccess' as View"), 'Settings opens Early Access as its own dedicated page.');
const earlyPanelSource = source('../src/components/EarlyAccessPanel.tsx');
for (const marker of [
  'Redeem an invite code', 'Redeeming…', 'Redeem code', 'Check again',
  'INVITE_SUCCESS_MESSAGE',
  'Early Supporter badge on your profile', 'Priority verification queue', 'Plus trial access',
  'boost credit', 'not a guaranteed paid product, payout, or investment', 'Perks are added automatically to your account once your invite code is redeemed.',
  'No Early Supporter badge yet.', 'No early access privileges are active on this account yet.',
]) ok(earlyPanelSource.includes(marker), `Early Access panel copy marker: ${marker}`);

const signUpSource = source('../src/components/SignUpScreen.tsx');
ok(signUpSource.includes('id="signup-invite-code"') && signUpSource.includes('Have an invite code? Optional') && signUpSource.includes('You can add or redeem an invite code later in Settings.'), 'Sign up exposes the optional non-blocking invite code field.');
ok(!/required[\s\S]{0,200}signup-invite-code|signup-invite-code[\s\S]{0,200}required/.test(signUpSource), 'The sign up invite code field must remain optional.');
const authSource = source('../src/components/AuthAccess.tsx');
ok(authSource.indexOf("client.rpc('complete_account_setup'") < authSource.indexOf('await redeemEarlyAccess(code, client)'), 'Onboarding redeems invite codes after account setup completes.');
ok(authSource.includes("window.dispatchEvent(new Event('signal:early-access-updated'))") && authSource.includes('Account ready.') && authSource.includes('INVITE_FAILURE_MESSAGE') && !authSource.includes('Invite code not applied:'), 'Onboarding redemption dispatches refresh events and reports non-blocking failures in human copy.');
ok(authSource.indexOf('await adopt(session);') > authSource.indexOf('await redeemEarlyAccess(code, client)') && authSource.includes('if (code)'), 'Invite redemption runs before session adoption and only when a code is entered.');
ok(authSource.includes('id="auth-invite-code"') && authSource.includes('Invite code (optional)'), 'Onboarding offers a non-blocking optional invite code field.');
const appSource = source('../src/App.tsx');
ok(appSource.includes('void applyEarlyAccessForCurrentUser()') && appSource.includes('.catch(() => {})'), 'Login auto-apply is best-effort and never blocks sign-in.');
ok(appSource.includes("window.dispatchEvent(new Event('signal:early-access-updated'))") && appSource.includes('INVITE_SUCCESS_MESSAGE'), 'Applied login grants dispatch a refresh event and toast.');
ok(appSource.includes("window.addEventListener('signal:toast'"), 'App listens for Early Access toast events.');
const profileApiSource = source('../src/services/profileApi.ts');
ok(profileApiSource.includes('earlySupporter: boolean') && profileApiSource.includes('raw.earlySupporter === true'), 'Profile details require the strict server earlySupporter flag.');
const profileEditorSource = source('../src/components/ProfileEditor.tsx');
ok(profileEditorSource.includes('<EarlySupporterBadge />') && profileEditorSource.includes('profile-editor-badge-row') && profileEditorSource.includes("signal:early-access-updated"), 'Profile editor renders the server-backed badge and refreshes it without replacing edits.');
const socialSource = source('../src/components/SocialFeedScreen.tsx');
const socialApiSource = source('../src/services/productApi.ts');
ok(socialApiSource.includes('early_supporter?:boolean') && socialSource.includes('profile.early_supporter===true&&<EarlySupporterBadge compact/>'), 'Social profiles render the Early Supporter badge only when the server flag is true.');

console.log(`Early Access unit checks passed: ${checks}. Redemption/status/auto-apply RPC contracts, error mappings, offline short-circuit, no local unlock, admin CSV/formula protection, grant payload validation, badge rendering, web/admin/AAL2 panel guard and integration markers are covered. No live backend or user data was touched.`);
