import path from 'node:path';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setupAuth, navigateTo } from './helpers/navigation.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const projectRef = new URL(backend).hostname.split('.')[0];
const authStorageKey = `sb-${projectRef}-auth-token`;
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function corsHeaders(request) {
  const origin = request.headers().origin || 'https://localhost';
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': request.headers()['access-control-request-headers']
      || 'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept,accept-profile,content-profile',
  };
}

async function fulfillJson(route, request, status, data) {
  const headers = corsHeaders(request);
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  if (status === 204) return route.fulfill({ status, headers, body: '' });
  return route.fulfill({
    status,
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(data ?? {}),
  });
}

async function serveLocal(context, directory = root) {
  await context.route('https://localhost/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    return route.fulfill({ path: path.resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname)) });
  });
}

async function waitForHeading(page, name, timeout = 12000) {
  const heading = page.getByRole('heading', { name, exact: true }).first();
  await heading.waitFor({ state: 'visible', timeout });
  return heading;
}

function makeUser(email = 'member@example.invalid', extra = {}) {
  return {
    id: '10000000-0000-4000-8000-000000000001',
    email,
    aud: 'authenticated',
    role: 'authenticated',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Fixture member' },
    factors: [],
    ...extra,
  };
}

let sessionSeq = 0;
function makeSession(user, { method = 'password', seq = ++sessionSeq } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const sid = `20000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
  const token = [
    Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from(JSON.stringify({
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      aal: 'aal1',
      exp: now + 3600,
      iat: now,
      session_id: sid,
      amr: [{ method, timestamp: now }],
    })).toString('base64url'),
    'fixture',
  ].join('.');
  return {
    access_token: token,
    refresh_token: `fixture-refresh-${seq}`,
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: 'bearer',
    user,
  };
}

async function enterCode(page, code) {
  const first = page.locator('.auth-code').first();
  await first.waitFor({ state: 'visible' });
  await first.evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData('text', value);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, code);
  assert.equal(
    await page.locator('.auth-code').evaluateAll(elements => elements.map(element => element.value).join('')),
    code,
    'pasted OTP is distributed across all eight boxes',
  );
}

async function localUnlockKeys(page) {
  return page.evaluate(() => Object.keys(localStorage).filter(key => /early|privilege|badge|waitlist/i.test(key)));
}

async function assertNoPageErrors(errors) {
  assert.deepEqual(errors, []);
}

// ---------------------------------------------------------------------------
// Sign up: optional invite field, onboarding carry-through, non-blocking failure
// and successful redemption before session adoption.
// ---------------------------------------------------------------------------
async function createSignupHarness(redeemResponder) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = makeUser('newmember@example.invalid', { user_metadata: { display_name: 'New Member' } });
  const state = {
    order: [],
    redeemBody: null,
    storedAtRedeem: null,
    profileSetupPending: true,
    tokenSeq: 0,
  };
  await context.addInitScript(() => {
    localStorage.setItem('signal:introduction:v1', 'done');
    window.__earlyEvents = 0;
    window.addEventListener('signal:early-access-updated', () => { window.__earlyEvents += 1; });
  });
  await serveLocal(context);
  let page;
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    let status = 200;
    let data = {};
    const pathname = url.pathname;
    if (pathname.endsWith('/signup')) {
      state.profileSetupPending = true;
      data = { ...user, identities: [{ id: user.id }] };
    } else if (pathname.endsWith('/token')) {
      data = makeSession(user, { method: 'password', seq: ++state.tokenSeq });
    } else if (pathname.endsWith('/verify')) {
      data = makeSession(user, { method: 'otp' });
    } else if (pathname.endsWith('/logout')) {
      status = 204;
    } else if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/complete_account_setup')) {
      state.order.push('complete_account_setup');
      state.profileSetupPending = false;
      status = 204;
    } else if (pathname.endsWith('/rpc/redeem_early_access')) {
      state.order.push('redeem_early_access');
      state.redeemBody = body;
      try {
        state.storedAtRedeem = await page.evaluate(key => Object.prototype.hasOwnProperty.call(localStorage, key), authStorageKey);
      } catch {
        state.storedAtRedeem = null;
      }
      const result = redeemResponder(body);
      status = result.status;
      data = result.body;
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: false } };
      else data = { data: {} };
    } else if (pathname.endsWith('/public-feed') || pathname.endsWith('/kyc-api')) {
      data = { data: [] };
    } else if (pathname.endsWith('/rest/v1/profiles')) {
      data = { account_setup_completed: !state.profileSetupPending };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors, user, state };
}

async function runSignupSuccessFlow() {
  const futureIso = new Date(Date.now() + 14 * 86400000).toISOString();
  const successBody = {
    redeemed: true,
    privilege_type: 'combined',
    applied: { early_supporter: true, priority_verification: true, plus_trial_days: 14, boost_credits: 2 },
    is_early_supporter: true,
    badge: 'Early Supporter',
    priority_verification: true,
    plus_trial_until: futureIso,
    boost_credits: 2,
    privileges: ['early_supporter', 'priority_verification', 'plus_trial_days', 'boost_credit'],
    redeemed_privilege_types: ['combined'],
    redeemed_count: 1,
  };
  const { context, page, errors, user, state } = await createSignupHarness(() => ({ status: 200, body: successBody }));
  try {
    await page.goto('https://localhost/#account');
    await waitForHeading(page, 'Welcome back');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('button', { name: 'Sign up', exact: true }).click();
    await waitForHeading(page, 'Create your account');
    assert.ok((await page.locator('label[for="signup-invite-code"]').innerText()).includes('Have an invite code? Optional'));
    assert.equal(await page.locator('#signup-invite-code').getAttribute('maxlength'), '40');
    assert.equal(await page.locator('#signup-invite-code').evaluate(element => element.required), false, 'invite code is optional');
    assert.equal(await page.locator('#signup-invite-code-help').innerText(), 'You can add or redeem an invite code later in Settings.');
    await page.locator('#signup-name').fill('New Member');
    await page.locator('#signup-email').fill(user.email);
    await page.locator('#signup-password').fill('signup-password');
    await page.locator('#signup-invite-code').fill('  signal-good1234  ');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Check your email');
    await enterCode(page, '12345678');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await waitForHeading(page, 'Choose your account type');
    const onboardingInvite = page.locator('#auth-invite-code');
    await onboardingInvite.waitFor();
    assert.ok((await page.locator('label[for="auth-invite-code"]').innerText()).includes('Invite code (optional)'));
    assert.equal(await onboardingInvite.inputValue(), '  signal-good1234  ', 'signup invite value carries into onboarding');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Home');
    await page.locator('.toast').filter({ hasText: 'Your Early Supporter perks are active.' }).waitFor({ state: 'visible' });
    assert.equal((await page.locator('.toast').innerText()).trim(), 'Your Early Supporter perks are active.');
    assert.deepEqual(state.order.slice(0, 2), ['complete_account_setup', 'redeem_early_access'], 'account setup completes before invite redemption');
    assert.deepEqual(state.redeemBody, { p_invite_code: 'SIGNAL-GOOD1234' }, 'redemption sends the trimmed uppercase code only');
    assert.equal(state.storedAtRedeem, false, 'no persistent auth token is stored when redemption runs');
    await page.waitForFunction(key => Boolean(localStorage.getItem(key)), authStorageKey);
    assert.equal(await page.evaluate(() => window.__earlyEvents), 1, 'successful onboarding redemption dispatches one refresh event');
    assert.deepEqual(await localUnlockKeys(page), [], 'redemption never writes local unlock keys');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

async function runSignupEmptyInviteFlow() {
  const { context, page, errors, user, state } = await createSignupHarness(() => {
    throw new Error('redeem must not be called when no invite code is entered');
  });
  try {
    await page.goto('https://localhost/#account');
    await waitForHeading(page, 'Welcome back');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('button', { name: 'Sign up', exact: true }).click();
    await waitForHeading(page, 'Create your account');
    await page.locator('#signup-name').fill('New Member');
    await page.locator('#signup-email').fill(user.email);
    await page.locator('#signup-password').fill('signup-password');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Check your email');
    await enterCode(page, '12345678');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await waitForHeading(page, 'Choose your account type');
    assert.equal(await page.locator('#auth-invite-code').inputValue(), '');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Home');
    await page.waitForTimeout(250);
    assert.deepEqual(state.order, ['complete_account_setup']);
    assert.equal(state.redeemBody, null, 'no redemption RPC is sent for an empty invite code');
    assert.equal(await page.locator('.toast').count(), 0, 'no invite toast is shown for an empty invite code');
    assert.equal(await page.evaluate(() => window.__earlyEvents), 0);
    await page.waitForFunction(key => Boolean(localStorage.getItem(key)), authStorageKey);
    assert.deepEqual(await localUnlockKeys(page), []);
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

async function runSignupFailureFlow() {
  const { context, page, errors, user, state } = await createSignupHarness(() => ({
    status: 400,
    body: { message: 'invite_code_expired', code: 'P0001', details: null, hint: null },
  }));
  try {
    await page.goto('https://localhost/#account');
    await waitForHeading(page, 'Welcome back');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('button', { name: 'Sign up', exact: true }).click();
    await waitForHeading(page, 'Create your account');
    await page.locator('#signup-name').fill('New Member');
    await page.locator('#signup-email').fill(user.email);
    await page.locator('#signup-password').fill('signup-password');
    await page.locator('#signup-invite-code').fill('  signal-expired1  ');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Check your email');
    await enterCode(page, '12345678');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await waitForHeading(page, 'Choose your account type');
    assert.equal(await page.locator('#auth-invite-code').inputValue(), '  signal-expired1  ');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await waitForHeading(page, 'Home');
    await page.locator('.toast').filter({ hasText: "Account ready. That invite code didn't work. Check and try again." }).waitFor({ state: 'visible' });
    assert.equal((await page.locator('.toast').innerText()).trim(), "Account ready. That invite code didn't work. Check and try again.");
    assert.deepEqual(state.order.slice(0, 2), ['complete_account_setup', 'redeem_early_access']);
    assert.deepEqual(state.redeemBody, { p_invite_code: 'SIGNAL-EXPIRED1' });
    assert.equal(state.storedAtRedeem, false);
    assert.equal(await page.evaluate(() => window.__earlyEvents), 0, 'failed redemption does not dispatch a refresh event');
    await page.waitForFunction(key => Boolean(localStorage.getItem(key)), authStorageKey);
    assert.deepEqual(await localUnlockKeys(page), [], 'failed redemption unlocks nothing locally');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------
// Login: best-effort server auto-apply for matching-email grants.
// ---------------------------------------------------------------------------
async function runLoginAutoApplyFlow() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = makeUser('autoapply@example.invalid', { user_metadata: { display_name: 'Auto Apply' } });
  const state = {
    applyCalls: 0,
    applyMode: 'fail',
    tokenCalls: 0,
    firstSessionUser: null,
    events: 0,
  };
  await context.addInitScript(() => {
    localStorage.setItem('signal:introduction:v1', 'done');
    window.__earlyEvents = 0;
    window.addEventListener('signal:early-access-updated', () => { window.__earlyEvents += 1; });
  });
  await serveLocal(context);
  let page;
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/token')) {
      state.tokenCalls += 1;
      data = makeSession(user, { method: 'password', seq: state.tokenCalls });
      state.firstSessionUser = data.user;
    } else if (pathname.endsWith('/auth/v1/logout')) {
      status = 204;
    } else if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rest/v1/profiles')) {
      data = { account_setup_completed: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      state.applyCalls += 1;
      if (state.applyMode === 'fail') {
        status = 500;
        data = { message: 'temporary server error' };
      } else {
        data = {
          applied: 1,
          applied_grants: [{ grant_id: 'grant-auto-1', privilege_type: 'early_supporter' }],
          is_early_supporter: true,
          badge: 'Early Supporter',
          priority_verification: false,
          plus_trial_until: null,
          boost_credits: 0,
          privileges: ['early_supporter'],
          redeemed_privilege_types: [],
          redeemed_count: 0,
        };
      }
    } else if (pathname.endsWith('/rpc/get_my_early_access_status')) {
      data = {};
    } else if (pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_feed_ads') data = { data: { tier: 'free', every: 5, max_ads: 2, ads: [] } };
      else data = { data: [] };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const login = async () => {
      await page.locator('#auth-email').fill(user.email);
      await page.locator('#auth-password').fill('signin-password');
      await page.locator('.auth-submit').click();
    };

    await page.goto('https://localhost/#account');
    await waitForHeading(page, 'Welcome back');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });

    await login();
    await waitForHeading(page, 'Home');
    await page.waitForFunction(() => window.__earlyEvents === 0);
    // Wait for the failed auto-apply call to settle.
    await page.waitForFunction(() => true);
    await page.waitForTimeout(350);
    assert.equal(state.applyCalls, 1, 'login triggers one best-effort auto-apply');
    assert.equal(await page.locator('.toast').count(), 0, 'failed auto-apply never shows a toast and never blocks login');
    assert.equal(await page.evaluate(() => window.__earlyEvents), 0);
    assert.deepEqual(await localUnlockKeys(page), [], 'auto-apply writes no local unlock keys');

    await page.getByRole('button', { name: 'Open account and sign-in', exact: true }).click();
    await waitForHeading(page, 'Settings & privacy', 10000);
    await page.locator('.settings-destructive').getByRole('button', { name: 'Sign out', exact: true }).click();
    const signOutDialog = page.locator('.settings-dialog');
    await signOutDialog.getByRole('heading', { name: 'Sign out of Project Goke?', exact: true }).waitFor();
    await signOutDialog.getByRole('button', { name: 'Sign out', exact: true }).click();
    await waitForHeading(page, 'Welcome back', 10000);
    await page.waitForFunction(key => !localStorage.getItem(key), authStorageKey);

    state.applyMode = 'success';
    await login();
    await waitForHeading(page, 'Home');
    await page.locator('.toast').filter({ hasText: 'Your Early Supporter perks are active.' }).waitFor({ state: 'visible' });
    assert.equal((await page.locator('.toast').innerText()).trim(), 'Your Early Supporter perks are active.');
    assert.equal(state.applyCalls, 2, 'second login runs auto-apply again');
    assert.equal(await page.evaluate(() => window.__earlyEvents), 1, 'successful auto-apply dispatches one refresh event');
    assert.deepEqual(await localUnlockKeys(page), [], 'successful auto-apply still writes no local unlock keys');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------
// Early Access Settings page: loading, empty, validation, mapped errors,
// held redemption, persistence, malformed status, retry, offline, layout.
// ---------------------------------------------------------------------------
async function createBillingHarness() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => {
    localStorage.setItem('signal:introduction:v1', 'done');
    window.__earlyEvents = 0;
    window.addEventListener('signal:early-access-updated', () => { window.__earlyEvents += 1; });
  });
  await serveLocal(context);
  const user = makeUser('photo@example.invalid', {
    app_metadata: { provider: 'email', providers: ['email'], project_signal_test_role: 'user', roles: ['requester'] },
    user_metadata: { display_name: 'Fixture member' },
  });
  const state = {
    statusBody: {},
    statusFail: false,
    statusGate: null,
    redeemHandler: null,
    redeemCalls: [],
    statusCalls: 0,
    applyCalls: 0,
  };
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      state.applyCalls += 1;
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/rpc/get_my_early_access_status')) {
      state.statusCalls += 1;
      const gate = state.statusGate;
      if (gate) await gate;
      if (state.statusFail) {
        status = 500;
        data = { message: 'status unavailable' };
      } else {
        data = state.statusBody;
      }
    } else if (pathname.endsWith('/rpc/redeem_early_access')) {
      state.redeemCalls.push(body);
      if (state.redeemHandler) {
        const result = await state.redeemHandler(body);
        status = result.status ?? 200;
        data = result.body ?? {};
      } else {
        status = 400;
        data = { message: 'invite_code_unavailable' };
      }
    } else if (pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_billing_status') data = { data: { tier: 'free', status: 'none', starts_at: null, ends_at: null } };
      else if (body.action === 'get_feed_ads') data = { data: { tier: 'free', every: 5, max_ads: 2, ads: [] } };
      else data = { data: [] };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors, state, user };
}

async function runBillingPanelFlow() {
  const { context, page, errors, state } = await createBillingHarness();
  const futureIso = new Date(Date.now() + 14 * 86400000).toISOString();
  const successBody = {
    redeemed: true,
    privilege_type: 'combined',
    applied: { early_supporter: true, priority_verification: true, plus_trial_days: 14, boost_credits: 2 },
    is_early_supporter: true,
    badge: 'Early Supporter',
    priority_verification: true,
    plus_trial_until: futureIso,
    boost_credits: 2,
    privileges: ['early_supporter', 'priority_verification', 'plus_trial_days', 'boost_credit'],
    redeemed_privilege_types: ['combined'],
    redeemed_count: 1,
  };
  try {
    const statusGate = deferred();
    state.statusGate = statusGate.promise;
    await page.goto('https://localhost/#account');
    await setupAuth(page, 'user');
    await waitForHeading(page, 'Settings & privacy');
    await page.locator('.settings-row').filter({ has: page.locator('.settings-row-title strong').filter({ hasText: /^Early Access$/ }) }).click();
    await waitForHeading(page, 'Early Access');
    await page.getByText('Checking your early access status…', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.early-access-panel').isVisible(), true);
    assert.equal(await page.locator('.early-access-skeleton').count(), 2, 'Early Access shows its own loading skeleton');
    assert.equal(await page.locator('#early-access-invite-code').getAttribute('placeholder'), 'GOKE-XXXXXXXX', 'Invite code placeholder uses the Project Goke prefix');

    state.statusGate = null;
    statusGate.resolve();
    await page.getByText('No Early Supporter badge yet.', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.getByText('No early access privileges are active on this account yet.', { exact: true }).isVisible(), true);
    assert.equal(await page.locator('.early-access-panel').getAttribute('aria-busy'), 'false');

    const input = page.locator('#early-access-invite-code');
    const submit = page.locator('.early-access-submit');
    assert.equal(await submit.isDisabled(), true, 'submit is disabled for an empty code');
    await input.fill('abc');
    await submit.click();
    await page.locator('.early-access-feedback.error').filter({ hasText: 'Invite codes must be 6 to 40 characters.' }).waitFor();
    assert.equal(state.redeemCalls.length, 0, 'client validation never calls the redemption RPC');

    const mappedErrors = [
      ['invite_code_expired', "That invite code didn't work. Check and try again."],
      ['invite_email_mismatch', "That invite code didn't work. Check and try again."],
      ['invite_already_redeemed', "That invite code didn't work. Check and try again."],
      ['invite_code_unavailable', "That invite code didn't work. Check and try again."],
      ['unexpected_server_failure', "That invite code didn't work. Check and try again."],
    ];
    for (let index = 0; index < mappedErrors.length; index += 1) {
      const [token, expected] = mappedErrors[index];
      const rawCode = `  signal-err${index}  `;
      state.redeemHandler = async () => ({
        status: 400,
        body: { message: token, code: 'P0001', details: null, hint: null },
      });
      await input.fill(rawCode);
      await submit.click();
      const feedback = page.locator('.early-access-feedback.error');
      await feedback.filter({ hasText: expected }).waitFor({ state: 'visible' });
      assert.equal((await feedback.innerText()).trim(), expected);
      assert.deepEqual(state.redeemCalls.at(-1), { p_invite_code: rawCode.trim().toUpperCase() }, `redemption normalizes the code before checking ${token}`);
    }

    state.redeemHandler = async () => ({ status: 200, body: {} });
    await input.fill('SIGNAL-UNCONFIRMED');
    await submit.click();
    await page.locator('.early-access-feedback.error')
      .filter({ hasText: "That invite code didn't work. Check and try again." })
      .waitFor({ state: 'visible' });

    const redeemGate = deferred();
    state.redeemHandler = async () => {
      await redeemGate.promise;
      state.statusBody = successBody;
      return { status: 200, body: successBody };
    };
    await input.fill('signal-wait1');
    await submit.click();
    await page.locator('.early-access-submit').filter({ hasText: 'Redeeming…' }).waitFor({ state: 'visible' });
    assert.equal(await submit.isDisabled(), true);
    assert.equal(await input.isDisabled(), true);
    assert.equal(await page.locator('.early-access-spinner').isVisible(), true);
    assert.equal(await page.locator('.early-access-panel').getAttribute('aria-busy'), 'true');
    state.statusBody = successBody;
    redeemGate.resolve();
    await page.locator('.early-access-feedback').filter({ hasText: 'Your Early Supporter perks are active.' }).waitFor({ state: 'visible' });
    await page.locator('.early-access-identity').filter({ hasText: 'Your badge is saved to your account.' }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.early-access-identity .early-supporter-badge').isVisible(), true);
    assert.equal(await input.inputValue(), '', 'successful redemption clears the input');
    const privilegeItems = (await page.locator('.early-access-privileges li').allInnerTexts()).map(value => value.trim());
    assert.ok(privilegeItems.includes('Early Supporter badge on your profile'), 'badge privilege is displayed');
    assert.ok(privilegeItems.includes('Priority verification queue'), 'priority verification is displayed');
    assert.ok(privilegeItems.some(value => value.startsWith('Plus trial access until')), 'Plus trial date is displayed');
    assert.ok(privilegeItems.includes('2 boost credits'), 'boost credits are displayed');
    const perkNote = await page.locator('.early-access-perk-note').innerText();
    assert.ok(perkNote.includes('not a guaranteed paid product, payout, or investment'));
    assert.ok(perkNote.includes('Perks are added automatically to your account once your invite code is redeemed.'));
    assert.equal(await page.evaluate(() => window.__earlyEvents), 1, 'panel redemption dispatches one refresh event');
    assert.deepEqual(await localUnlockKeys(page), [], 'panel redemption stores no local unlock');
    assert.equal(await page.locator('.early-access-panel').getByRole('button', { name: 'Try again', exact: true }).count(), 0, 'panel uses Check again instead of the billing retry label');

    // Reloading re-fetches the server-persisted status rather than restoring a local unlock.
    // Clear the app's session-lock marker so the reload exercises a fresh signed-in boot
    // (session lock itself is covered by tests/browser-session-lock.mjs).
    await page.evaluate(() => localStorage.removeItem('signal:session-lock-user'));
    await page.reload();
    await waitForHeading(page, 'Settings & privacy');
    await page.locator('.settings-row').filter({ has: page.locator('.settings-row-title strong').filter({ hasText: /^Early Access$/ }) }).click();
    await waitForHeading(page, 'Early Access');
    await page.locator('.early-access-summary .early-supporter-badge').waitFor({ state: 'visible' });
    assert.ok((await page.locator('.early-access-summary').innerText()).includes('Your badge is saved to your account.'));
    assert.deepEqual(await localUnlockKeys(page), []);

    // Malformed server payload normalizes to an empty status.
    state.statusBody = { unexpected: 'shape' };
    await page.evaluate(() => window.dispatchEvent(new Event('signal:early-access-updated')));
    await page.getByText('No Early Supporter badge yet.', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.getByText('No early access privileges are active on this account yet.', { exact: true }).isVisible(), true);

    // Status failure shows Check again and retry recovers.
    state.statusFail = true;
    state.statusBody = successBody;
    const callsBeforeError = state.statusCalls;
    await page.evaluate(() => window.dispatchEvent(new Event('signal:early-access-updated')));
    await page.locator('.early-access-status-error')
      .filter({ hasText: "Couldn't load your early access status. Check your connection and try again." })
      .waitFor({ state: 'visible' });
    const checkAgain = page.locator('.early-access-panel').getByRole('button', { name: 'Check again', exact: true });
    assert.equal(await checkAgain.isVisible(), true);
    assert.ok(state.statusCalls > callsBeforeError);
    state.statusFail = false;
    await checkAgain.click();
    await page.locator('.early-access-status-error').waitFor({ state: 'detached' });
    await page.locator('.early-access-summary .early-supporter-badge').waitFor({ state: 'visible' });

    // Offline notice, offline submit short-circuit, and recovery on reconnect.
    const redeemCallsBeforeOffline = state.redeemCalls.length;
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    await page.getByText("You're offline. Reconnect to check or redeem an invite code.", { exact: true }).waitFor({ state: 'visible' });
    await input.fill('signal-offline1');
    await submit.click();
    await page.locator('.early-access-feedback.error')
      .filter({ hasText: "You're offline. Connect to the internet to redeem an invite code." })
      .waitFor({ state: 'visible' });
    assert.equal(state.redeemCalls.length, redeemCallsBeforeOffline, 'offline submit prevents the redemption RPC');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
      window.dispatchEvent(new Event('online'));
    });
    await page.locator('.early-access-offline').waitFor({ state: 'detached' });
    await page.locator('.early-access-summary .early-supporter-badge').waitFor({ state: 'visible' });

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('.early-access-panel');
        const rect = panel?.getBoundingClientRect();
        return {
          documentFits: document.documentElement.scrollWidth <= innerWidth,
          panelFits: Boolean(rect) && rect.left >= -1 && rect.right <= innerWidth + 1,
          billingPage: document.querySelectorAll('.billing-page').length,
          fontFamily: panel ? getComputedStyle(panel).fontFamily : '',
        };
      });
      assert.ok(layout.documentFits && layout.panelFits, `Early Access Settings layout broke at ${width}px: ${JSON.stringify(layout)}`);
      assert.equal(layout.billingPage, 0, 'Early Access opens on its own Settings sub-page instead of inside Plan & Billing');
      assert.ok(layout.fontFamily.includes('Manrope'), 'Early Access surface uses Manrope');
    }
    assert.equal(await page.locator('.early-access-panel').getByRole('button', { name: 'Try again', exact: true }).count(), 0);
    assert.deepEqual(await localUnlockKeys(page), []);
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------
// Profile editor: Early Supporter badge reflects server state, refreshes
// without discarding unsaved edits, and survives save responses that omit
// the flag unless the server explicitly sends false/true.
// ---------------------------------------------------------------------------
async function runProfileBadgeFlow() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
  await serveLocal(context);
  const userId = '10000000-0000-4000-8000-000000000001';
  const user = makeUser('photo@example.invalid', {
    app_metadata: { provider: 'email', providers: ['email'], project_signal_test_role: 'user', roles: ['requester'] },
    user_metadata: { display_name: 'Fixture member' },
  });
  const state = {
    profile: {
      userId,
      displayName: 'Fixture member',
      username: null,
      bio: null,
      schoolAttended: null,
      relationshipStatus: null,
      city: null,
      stateName: null,
      country: 'Nigeria',
      visibility: {},
      locationPermission: false,
      hasPhoto: false,
      earlySupporter: false,
    },
    saveResponse: null,
    saves: [],
    detailsReads: 0,
  };
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_feed_ads') data = { data: { tier: 'free', every: 5, max_ads: 2, ads: [] } };
      else if (body.action === 'get_profile_details') {
        state.detailsReads += 1;
        data = { data: { ...state.profile } };
      } else if (body.action === 'get_profile_photo') {
        data = { data: { url: null } };
      } else if (body.action === 'save_profile_details') {
        state.saves.push(body);
        data = { data: state.saveResponse ?? { ...state.profile }, message: 'Profile saved.' };
      } else data = { data: [] };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const draftBio = 'Unsaved draft bio stays here';
  try {
    await page.goto('https://localhost/#account');
    await setupAuth(page, 'user');
    await waitForHeading(page, 'Settings & privacy');
    await page.locator('.settings-row').filter({ hasText: 'Edit profile' }).click();
    await waitForHeading(page, 'Edit profile');
    await page.locator('#profile-bio').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.profile-editor-badge-row').count(), 0, 'badge is hidden when server state is false');
    await page.locator('#profile-bio').fill(draftBio);

    state.profile.earlySupporter = true;
    await page.evaluate(() => window.dispatchEvent(new Event('signal:early-access-updated')));
    const badgeRow = page.locator('.profile-editor-badge-row');
    await badgeRow.waitFor({ state: 'visible' });
    assert.ok((await badgeRow.innerText()).includes('Early Supporter'));
    assert.ok((await badgeRow.innerText()).includes('Saved to your account.'));
    assert.equal(await badgeRow.locator('.early-supporter-badge').isVisible(), true);
    assert.equal(await page.locator('#profile-bio').inputValue(), draftBio, 'badge refresh preserves unsaved edits');
    assert.ok(state.detailsReads >= 2, 'badge refresh re-reads server profile');

    state.profile.earlySupporter = false;
    await page.evaluate(() => window.dispatchEvent(new Event('signal:early-access-updated')));
    await badgeRow.waitFor({ state: 'detached' });
    assert.equal(await page.locator('#profile-bio').inputValue(), draftBio, 'badge removal preserves unsaved edits');

    state.profile.earlySupporter = true;
    await page.evaluate(() => window.dispatchEvent(new Event('signal:early-access-updated')));
    await badgeRow.waitFor({ state: 'visible' });

    // Save response omits earlySupporter: preserve the known server flag.
    const omitted = { ...state.profile };
    delete omitted.earlySupporter;
    state.saveResponse = omitted;
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.locator('.profile-editor-feedback.success').filter({ hasText: 'Profile saved.' }).waitFor({ state: 'visible' });
    assert.equal(state.saves.length, 1);
    assert.equal(state.saves[0].action, 'save_profile_details');
    assert.equal(state.saves[0].bio, draftBio);
    await badgeRow.waitFor({ state: 'visible' });
    assert.ok((await badgeRow.innerText()).includes('Early Supporter'), 'omitted save flag keeps the server badge');

    // Explicit false removes the badge.
    state.saveResponse = { ...state.profile, earlySupporter: false };
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.profile-editor-badge-row'));
    assert.equal(state.saves.length, 2);

    // Explicit true restores the badge.
    state.saveResponse = { ...state.profile, earlySupporter: true };
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await badgeRow.waitFor({ state: 'visible' });
    assert.equal(state.saves.length, 3);

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => {
        const editor = document.querySelector('.profile-editor');
        const rect = editor?.getBoundingClientRect();
        return {
          documentFits: document.documentElement.scrollWidth <= innerWidth,
          editorFits: Boolean(rect) && rect.left >= -1 && rect.right <= innerWidth + 1,
        };
      });
      assert.ok(layout.documentFits && layout.editorFits, `Profile editor badge layout broke at ${width}px: ${JSON.stringify(layout)}`);
    }
    assert.deepEqual(await localUnlockKeys(page), [], 'profile badge flow writes no local unlock');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------
// Social profile: compact Early Supporter badge appears only when the server
// returns early_supporter: true, and re-fetches each time the profile opens.
// ---------------------------------------------------------------------------
async function runSocialBadgeFlow() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
  await serveLocal(context);
  const userId = '10000000-0000-4000-8000-000000000001';
  const user = makeUser('photo@example.invalid', {
    app_metadata: { provider: 'email', providers: ['email'], project_signal_test_role: 'user', roles: ['requester'] },
    user_metadata: { display_name: 'Fixture member' },
  });
  const state = { mode: 'false', profileReads: 0 };
  const baseProfile = {
    id: userId,
    display_name: 'Ayo Member',
    created_at: '2026-10-01T10:00:00Z',
    followers_count: 12,
    following_count: 4,
    posts_count: 3,
    is_following: false,
    businesses: [],
    photo_url: null,
  };
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_feed_ads') data = { data: { tier: 'free', every: 5, max_ads: 2, ads: [] } };
      else if (body.action === 'get_social_profile') {
        state.profileReads += 1;
        if (state.mode === 'false') data = { data: { ...baseProfile, early_supporter: false } };
        else if (state.mode === 'true') data = { data: { ...baseProfile, early_supporter: true } };
        else if (state.mode === 'omitted') data = { data: { ...baseProfile, early_supporter: undefined } };
        else data = { data: { ...baseProfile } };
      } else data = { data: {} };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('https://localhost/#account');
    await setupAuth(page, 'user');
    await navigateTo(page, 'social');
    const nameRow = page.locator('.social-profile-name-row');
    const compactBadge = page.locator('.social-profile-name-row .early-supporter-badge.is-compact');

    for (const mode of ['false', 'omitted', 'absent']) {
      state.mode = mode;
      await page.getByRole('button', { name: 'My profile', exact: true }).click();
      await page.locator('.social-profile-card').waitFor({ state: 'visible' });
      await page.locator('.social-profile-name-row h3').filter({ hasText: 'Ayo Member' }).waitFor({ state: 'visible' });
      assert.equal(await nameRow.count(), 1);
      assert.equal(await compactBadge.count(), 0, `no badge for early_supporter mode ${mode}`);
      if (mode !== 'absent') {
        await page.locator('.social-profile-card').getByRole('button', { name: 'Back to feed', exact: true }).click();
        await page.getByRole('button', { name: 'My profile', exact: true }).waitFor({ state: 'visible' });
      }
    }

    state.mode = 'true';
    await page.locator('.social-profile-card').getByRole('button', { name: 'Back to feed', exact: true }).click();
    const readsBeforeTrue = state.profileReads;
    await page.getByRole('button', { name: 'My profile', exact: true }).click();
    await compactBadge.waitFor({ state: 'visible' });
    await page.locator('.social-profile-name-row h3').filter({ hasText: 'Ayo Member' }).waitFor({ state: 'visible' });
    assert.equal(await compactBadge.locator('text=Early Supporter').isVisible(), true);
    assert.equal(await compactBadge.evaluate(element => element.hasAttribute('data-early-supporter-badge')), true);
    assert.ok(state.profileReads > readsBeforeTrue, 'reopening My profile refetches the server badge flag');

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => {
        const card = document.querySelector('.social-profile-card');
        const heading = document.querySelector('.page-heading');
        const back = card?.querySelector('button');
        const rect = card?.getBoundingClientRect();
        const headingRect = heading?.getBoundingClientRect();
        const backRect = back?.getBoundingClientRect();
        return {
          documentFits: document.documentElement.scrollWidth <= innerWidth,
          cardFits: Boolean(rect) && rect.left >= -1 && rect.right <= innerWidth + 1,
          toolbarHidden: !document.querySelector('.social-shell > .social-toolbar'),
          headingGap: headingRect && rect ? rect.top - headingRect.bottom : null,
          backAtTop: Boolean(rect && backRect) && backRect.top - rect.top <= 18,
          startsWithBack: card?.firstElementChild?.textContent?.trim() === 'Back to feed',
        };
      });
      assert.ok(layout.documentFits && layout.cardFits, `Social badge layout broke at ${width}px: ${JSON.stringify(layout)}`);
      assert.ok(layout.toolbarHidden && layout.headingGap !== null && layout.headingGap <= 14 && layout.backAtTop && layout.startsWithBack, `Social profile card must start directly under the heading with Back to feed at its top: ${JSON.stringify(layout)}`);
    }
    assert.deepEqual(await localUnlockKeys(page), [], 'social badge flow writes no local unlock');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------
// Web-only admin console: AAL1 gate, TOTP upgrade, waitlist filters/statuses,
// formula-safe CSV export, refresh failure recovery, grant generation and
// responsive layout.
// ---------------------------------------------------------------------------
async function runAdminConsoleFlow() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'admin-early@example.invalid',
    aud: 'authenticated',
    role: 'authenticated',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    factors: [{
      id: '20000000-0000-4000-8000-000000000001',
      factor_type: 'totp',
      status: 'verified',
      friendly_name: 'Test authenticator',
    }],
  };
  const state = {
    roles: ['requester', 'admin'],
    aal: 'aal1',
    earlyCalls: [],
    waitlist: [
      {
        id: '70000000-0000-4000-8000-000000000001',
        email: 'ada@example.invalid',
        name: '=HYPERLINK("http://evil","click")',
        role_intent: 'provider',
        state: 'Lagos',
        country: 'ng',
        referral_code: 'signal2026',
        status: 'waiting',
        consent_waitlist: true,
        created_at: '2026-12-20T09:15:00.000Z',
        invited_at: null,
        accepted_at: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000002',
        email: 'tunde@example.invalid',
        name: 'Tunde Adeyemi',
        role_intent: 'student',
        state: 'Oyo',
        country: 'NG',
        referral_code: null,
        status: 'waiting',
        consent_waitlist: true,
        created_at: '2026-12-21T12:30:00.000Z',
        invited_at: null,
        accepted_at: null,
      },
    ],
    grants: [
      {
        id: '71000000-0000-4000-8000-000000000001',
        email: null,
        invite_code: 'signal-old001',
        privilege_type: 'early_supporter',
        privilege_value: {},
        status: 'active',
        expires_at: null,
        granted_at: '2026-12-01T10:00:00.000Z',
        redeemed_at: null,
      },
    ],
    waitlistGate: null,
    waitlistGateHeld: false,
    failPanel: false,
    updateFailNext: false,
    generateGate: null,
    generateHandler: null,
  };
  const waitlistGate = deferred();
  state.waitlistGate = waitlistGate.promise;
  state.releaseWaitlist = waitlistGate.resolve;
  const jwt = () => [
    Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from(JSON.stringify({
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      aal: state.aal,
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      session_id: '30000000-0000-4000-8000-000000000001',
    })).toString('base64url'),
    'test-signature',
  ].join('.');
  const session = () => ({
    access_token: jwt(),
    refresh_token: 'fixture-refresh-admin',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: 'bearer',
    user,
  });
  await context.addInitScript(({ key, value }) => {
    localStorage.setItem('signal:introduction:v1', 'done');
    localStorage.setItem(key, value);
  }, { key: authStorageKey, value: JSON.stringify(session()) });
  await serveLocal(context, fileURLToPath(new URL('../web/admin/dist/', import.meta.url)));
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/challenge')) {
      data = { id: '40000000-0000-4000-8000-000000000001', expires_at: Date.now() + 60000 };
    } else if (pathname.endsWith('/factors')) {
      const factor = user.factors[0];
      data = { all: [factor], totp: [factor] };
    } else if (pathname.endsWith('/aal')) {
      data = { currentLevel: state.aal, nextLevel: state.aal === 'aal2' ? 'aal2' : 'aal2' };
    } else if (pathname.endsWith('/verify')) {
      state.aal = 'aal2';
      data = session();
    } else if (pathname.endsWith('/product-api')) {
      const action = body.action;
      if (['get_waitlist_signups', 'update_waitlist_signup', 'get_early_access_grants', 'generate_early_access_grants'].includes(action)) {
        state.earlyCalls.push(body);
      }
      if (action === 'get_account_access') {
        data = { data: { roles: state.roles, aal: state.aal } };
      } else if (action === 'get_operations_queue') {
        data = { data: { reports: [], privacyRequests: [], audit: [] } };
      } else if (action === 'get_sponsor_review_queue' || action === 'get_news_reporter_queue') {
        data = { data: { requests: [] } };
      } else if (action === 'get_student_verification_queue') {
        data = { data: [] };
      } else if (action === 'get_waitlist_signups') {
        if (state.waitlistGateHeld) await state.waitlistGate;
        if (state.failPanel) {
          status = 400;
          data = { error: 'Waitlist service unavailable' };
        } else {
          const filtered = body.status
            ? state.waitlist.filter(item => item.status === body.status)
            : state.waitlist;
          data = { data: { signups: filtered } };
        }
      } else if (action === 'get_early_access_grants') {
        if (state.failPanel) {
          status = 400;
          data = { error: 'Waitlist service unavailable' };
        } else {
          data = { data: { grants: state.grants } };
        }
      } else if (action === 'update_waitlist_signup') {
        if (state.updateFailNext) {
          state.updateFailNext = false;
          status = 400;
          data = { error: 'Waitlist update failed' };
        } else {
          const row = state.waitlist.find(item => item.id === body.id);
          if (!row) {
            status = 404;
            data = { error: 'Waitlist signup not found' };
          } else {
            row.status = body.status;
            if (body.status === 'invited') row.invited_at = '2026-12-25T10:00:00.000Z';
            if (body.status === 'accepted') row.accepted_at = '2026-12-25T10:05:00.000Z';
            data = { data: { id: row.id, status: row.status, invited_at: row.invited_at, accepted_at: row.accepted_at } };
          }
        }
      } else if (action === 'generate_early_access_grants') {
        const gate = state.generateGate;
        if (gate) await gate;
        if (state.generateHandler) {
          const result = await state.generateHandler(body);
          status = result.status ?? 200;
          data = result.body ?? {};
        } else {
          status = 400;
          data = { error: 'Generation responder missing' };
        }
      } else {
        data = { data: [] };
      }
    } else if (pathname.endsWith('/kyc-api')) {
      data = { data: [] };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const updateCalls = () => state.earlyCalls.filter(call => call.action === 'update_waitlist_signup');
  const generateCalls = () => state.earlyCalls.filter(call => call.action === 'generate_early_access_grants');
  try {
    await page.goto('https://localhost/#account');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
    await waitForHeading(page, 'Team account');
    await page.getByRole('button', { name: /Staff tools/ }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Staff tools/ }).click();
    await waitForHeading(page, 'Administration');
    await page.getByText('Verify your authenticator in Account security before continuing.', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.early-admin').count(), 0, 'AAL1 staff view never mounts Early Access admin tools');
    assert.equal(state.earlyCalls.length, 0, 'no waitlist or grant calls happen before AAL2');

    await page.getByRole('button', { name: 'Back to team account', exact: true }).click();
    await waitForHeading(page, 'Team account');
    await page.getByRole('button',{ name: 'Security', exact: true }).click();
    await waitForHeading(page, 'Security');
    await page.getByLabel('Authenticator code', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Verify code', exact: true }).click();
    await page.getByText('Two-step verification active', { exact: true }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Back to team account', exact: true }).click();
    await waitForHeading(page, 'Team account');
    state.waitlistGateHeld = true;
    await page.getByRole('button', { name: /Staff tools/ }).click();
    await waitForHeading(page, 'Administration');
    await page.getByText('Loading Early Access admin tools…', { exact: true }).waitFor({ state: 'visible' });
    state.waitlistGateHeld = false;
    state.releaseWaitlist();

    const waitlistRows = page.locator('article[data-early-waitlist-row]');
    await waitlistRows.first().waitFor({ state: 'visible' });
    assert.equal(await waitlistRows.count(), 2);
    const ada = page.locator('article[data-early-waitlist-row][data-email="ada@example.invalid"]');
    const tunde = page.locator('article[data-early-waitlist-row][data-email="tunde@example.invalid"]');
    await ada.waitFor({ state: 'visible' });
    const adaText = await ada.innerText();
    assert.ok(adaText.includes('=HYPERLINK("http://evil","click")'), 'formula-like name is displayed as plain text');
    assert.equal(await ada.locator('a').count(), 0, 'formula-like name never becomes a link');
    assert.ok(adaText.includes('Service provider'));
    assert.ok(adaText.includes('Lagos'));
    assert.ok(adaText.includes('NG'));
    assert.ok(adaText.includes('Referral SIGNAL2026'), 'referral is normalized to uppercase');
    assert.equal((await ada.locator('.early-admin-pill').innerText()).trim(), 'Waiting');
    const tundeText = await tunde.innerText();
    assert.ok(tundeText.includes('Student'));
    assert.ok(tundeText.includes('Oyo'));
    assert.deepEqual(
      await waitlistRows.evaluateAll(rows => rows.map(row => row.querySelectorAll('.early-admin-pill').length)),
      [1, 1],
      'each waitlist row shows exactly one status pill',
    );
    const grantRow = page.locator('[data-early-grant-row]');
    assert.equal(await grantRow.count(), 1);
    await grantRow.filter({ hasText: 'SIGNAL-OLD001' }).waitFor({ state: 'visible' });

    const filter = page.locator('#early-admin-waitlist-filter');
    await filter.selectOption('invited');
    await page.getByRole('heading', { name: 'No waitlist signups match this status', exact: true }).waitFor({ state: 'visible' });
    assert.equal(state.earlyCalls.filter(call => call.action === 'get_waitlist_signups').at(-1).status, 'invited');
    assert.equal(await page.getByRole('button', { name: 'Export waitlist CSV', exact: true }).isDisabled(), true, 'CSV export is disabled when the filtered list is empty');
    await filter.selectOption('');
    await waitlistRows.first().waitFor({ state: 'visible' });
    assert.equal(await waitlistRows.count(), 2);

    await ada.getByRole('button', { name: 'Mark invited', exact: true }).click();
    await page.getByText('Waitlist status updated.', { exact: true }).waitFor({ state: 'visible' });
    assert.deepEqual(updateCalls().at(-1), {
      action: 'update_waitlist_signup',
      id: '70000000-0000-4000-8000-000000000001',
      status: 'invited',
    });
    await ada.locator('.early-admin-pill').filter({ hasText: 'Invited' }).waitFor({ state: 'visible' });

    await ada.getByRole('button', { name: 'Mark accepted', exact: true }).click();
    await ada.locator('.early-admin-pill').filter({ hasText: 'Accepted' }).waitFor({ state: 'visible' });
    assert.equal(updateCalls().at(-1).status, 'accepted');

    state.updateFailNext = true;
    await ada.getByRole('button', { name: 'Decline', exact: true }).click();
    const updateAlert = page.locator('.early-admin [role="alert"]').filter({ hasText: 'Waitlist update failed' });
    await updateAlert.waitFor({ state: 'visible' });
    assert.equal((await ada.locator('.early-admin-pill').innerText()).trim(), 'Accepted', 'failed status update leaves the server-confirmed status intact');

    await ada.getByRole('button', { name: 'Decline', exact: true }).click();
    await ada.locator('.early-admin-pill').filter({ hasText: 'Declined' }).waitFor({ state: 'visible' });
    await updateAlert.waitFor({ state: 'detached' });
    assert.equal(updateCalls().at(-1).status, 'declined');
    await page.getByText('Waitlist status updated.', { exact: true }).waitFor({ state: 'visible' });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export waitlist CSV', exact: true }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'signal-early-access-waitlist.csv');
    const csvPath = await download.path();
    const csv = await readFile(csvPath, 'utf8');
    const csvLines = csv.split(/\r?\n/);
    assert.equal(csvLines[0], 'Email,Name,Role intent,State,Country,Referral code,Status,Consent,Created at,Invited at,Accepted at');
    assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"",""click"")"'), 'formula-like name is quoted and neutralized in CSV');
    assert.ok(csv.includes('SIGNAL2026'), 'referral code export is uppercase');
    assert.ok(csv.includes('ada@example.invalid'));

    state.failPanel = true;
    await page.getByRole('button', { name: 'Refresh Early Access tools', exact: true }).click();
    const refreshAlert = page.locator('.early-admin [role="alert"]').filter({ hasText: 'Waitlist service unavailable' });
    await refreshAlert.waitFor({ state: 'visible' });
    state.failPanel = false;
    await page.getByRole('button', { name: 'Refresh Early Access tools', exact: true }).click();
    await refreshAlert.waitFor({ state: 'detached' });
    await waitlistRows.first().waitFor({ state: 'visible' });

    const countInput = page.locator('#early-admin-count');
    const generateButton = page.locator('.early-admin-form button[type="submit"]');
    await page.locator('#early-admin-email').fill('ada@example.invalid');
    await page.locator('#early-admin-custom-code').fill('TEST-CODE1');
    await countInput.fill('2');
    assert.equal(await page.locator('#early-admin-email').inputValue(), '', 'multi-code generation clears the bound email');
    assert.equal(await page.locator('#early-admin-email').isDisabled(), true, 'multi-code generation disables the bound email');
    assert.equal(await page.locator('#early-admin-custom-code').inputValue(), '', 'multi-code generation clears the custom code');
    assert.equal(await page.locator('#early-admin-custom-code').isDisabled(), true, 'multi-code generation disables the custom code');
    assert.equal((await generateButton.innerText()).trim(), 'Generate invite codes');

    const bulkGate = deferred();
    state.generateGate = bulkGate.promise;
    state.generateHandler = async () => ({
      status: 200,
      body: {
        data: {
          grants: [
            {
              id: '72000000-0000-4000-8000-000000000001',
              email: null,
              invite_code: 'signal-bulk01',
              privilege_type: 'early_supporter',
              privilege_value: {},
              status: 'active',
              expires_at: null,
              granted_at: '2026-12-25T10:00:00.000Z',
              redeemed_at: null,
            },
            {
              id: '72000000-0000-4000-8000-000000000002',
              email: null,
              invite_code: 'signal-bulk02',
              privilege_type: 'early_supporter',
              privilege_value: {},
              status: 'active',
              expires_at: null,
              granted_at: '2026-12-25T10:00:00.000Z',
              redeemed_at: null,
            },
          ],
        },
      },
    });
    await generateButton.click();
    await page.getByRole('button', { name: 'Generating…', exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: 'Generating…', exact: true }).isDisabled(), true);
    state.generateGate = null;
    bulkGate.resolve();
    await page.getByText('2 invite codes generated.', { exact: true }).waitFor({ state: 'visible' });
    const generatedCodes = page.locator('[data-early-generated-code]');
    assert.equal(await generatedCodes.count(), 2);
    assert.deepEqual(await generatedCodes.allInnerTexts(), ['SIGNAL-BULK01', 'SIGNAL-BULK02']);
    const bulkPayload = generateCalls().at(-1);
    assert.deepEqual(bulkPayload, {
      action: 'generate_early_access_grants',
      privilegeType: 'early_supporter',
      privilegeValue: {},
      count: 2,
    });
    assert.equal('email' in bulkPayload, false);
    assert.equal('inviteCode' in bulkPayload, false);
    assert.equal('expiresAt' in bulkPayload, false);

    await countInput.fill('1');
    await page.locator('#early-admin-privilege-type').selectOption('combined');
    await page.locator('#early-admin-plus-days').fill('10');
    await page.locator('#early-admin-boost-credits').fill('3');
    await page.locator('#early-admin-email').fill('ada@example.invalid');
    await page.locator('#early-admin-custom-code').fill('signal-custom2');
    await page.locator('#early-admin-expires').fill('2027-01-15T10:30');
    assert.equal((await generateButton.innerText()).trim(), 'Generate invite code');
    state.generateHandler = async () => ({
      status: 200,
      body: {
        data: {
          id: '72000000-0000-4000-8000-000000000003',
          email: 'ada@example.invalid',
          invite_code: 'SIGNAL-CUSTOM2',
          privilege_type: 'combined',
          privilege_value: { early_supporter: true, priority_verification: true, plus_trial_days: 10, boost_credits: 3 },
          status: 'active',
          expires_at: '2027-01-15T10:30:00.000Z',
          granted_at: '2026-12-25T10:00:00.000Z',
          redeemed_at: null,
        },
      },
    });
    await generateButton.click();
    await page.getByText('Invite code generated.', { exact: true }).waitFor({ state: 'visible' });
    await generatedCodes.filter({ hasText: 'SIGNAL-CUSTOM2' }).waitFor({ state: 'visible' });
    const singlePayload = generateCalls().at(-1);
    assert.equal(singlePayload.privilegeType, 'combined');
    assert.deepEqual(singlePayload.privilegeValue, {
      early_supporter: true,
      priority_verification: true,
      plus_trial_days: 10,
      boost_credits: 3,
    });
    assert.equal(singlePayload.count, 1);
    assert.equal(singlePayload.email, 'ada@example.invalid');
    assert.equal(singlePayload.inviteCode, 'SIGNAL-CUSTOM2');
    assert.equal(typeof singlePayload.expiresAt, 'string');
    assert.ok(singlePayload.expiresAt.endsWith('Z'));
    assert.ok(Date.parse(singlePayload.expiresAt) > Date.now(), 'expiry is serialized as a future ISO instant');

    const generateCallsBeforeValidation = generateCalls().length;
    await countInput.fill('0');
    await generateButton.click();
    await page.locator('.early-admin-feedback.error').filter({ hasText: 'Generate between 1 and 50 invite codes.' }).waitFor({ state: 'visible' });
    assert.equal(generateCalls().length, generateCallsBeforeValidation, 'invalid count is rejected before any server call');

    await countInput.fill('1');
    await page.locator('#early-admin-email').fill('not-an-email');
    await generateButton.click();
    await page.locator('.early-admin-feedback.error').filter({ hasText: 'Enter a valid email address.' }).waitFor({ state: 'visible' });
    assert.equal(generateCalls().length, generateCallsBeforeValidation, 'invalid email is rejected before any server call');

    await page.locator('#early-admin-email').fill('');
    await page.locator('#early-admin-expires').fill('');
    state.generateHandler = async () => ({ status: 200, body: { data: {} } });
    await generateButton.click();
    await page.locator('.early-admin-feedback.error')
      .filter({ hasText: 'We could not confirm the generated invite codes. Please try again.' })
      .waitFor({ state: 'visible' });
    assert.equal(generateCalls().length, generateCallsBeforeValidation + 1);

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('.early-admin');
        const rect = panel?.getBoundingClientRect();
        return {
          documentFits: document.documentElement.scrollWidth <= innerWidth,
          panelFits: Boolean(rect) && rect.left >= -1 && rect.right <= innerWidth + 1,
        };
      });
      assert.ok(layout.documentFits && layout.panelFits, `Early Access admin layout broke at ${width}px: ${JSON.stringify(layout)}`);
    }
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

async function runNonAdminStaffFlow() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
  await serveLocal(context, fileURLToPath(new URL('../web/admin/dist/', import.meta.url)));
  const user = makeUser('moderator@example.invalid', {
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Fixture moderator' },
  });
  const session = makeSession(user, { method: 'password' });
  await context.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
    key: authStorageKey,
    value: JSON.stringify(session),
  });
  const state = { earlyCalls: [] };
  await context.route(`${backend}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return fulfillJson(route, request, 204);
    let body = {};
    try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
    const pathname = url.pathname;
    let status = 200;
    let data = {};
    if (pathname.endsWith('/auth/v1/user')) {
      data = user;
    } else if (pathname.endsWith('/device-access')) {
      data = { verified: true };
    } else if (pathname.endsWith('/rpc/apply_early_access_for_current_user')) {
      data = { applied: 0, applied_grants: [] };
    } else if (pathname.endsWith('/product-api')) {
      if (['get_waitlist_signups', 'update_waitlist_signup', 'get_early_access_grants', 'generate_early_access_grants'].includes(body.action)) {
        state.earlyCalls.push(body);
      }
      if (body.action === 'get_account_access') data = { data: { roles: ['requester', 'moderator'], aal: 'aal2' } };
      else if (body.action === 'get_operations_queue') data = { data: { reports: [], privacyRequests: [], audit: [] } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else data = { data: [] };
    } else if (pathname.endsWith('/kyc-api')) {
      data = { data: [] };
    } else if (pathname.endsWith('/public-feed')) {
      data = { data: [] };
    } else if (pathname.includes('/rest/v1/')) {
      data = [];
    }
    return fulfillJson(route, request, status, data);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('https://localhost/#account');
    await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
    await waitForHeading(page, 'Team account');
    await page.getByRole('button', { name: /Staff tools/ }).click();
    await waitForHeading(page, 'Administration');
    assert.equal(await page.locator('.early-admin').count(), 0, 'non-admin staff never see Early Access administration');
    assert.equal(await page.getByText('Early Access waitlist and invites', { exact: true }).count(), 0);
    assert.equal(state.earlyCalls.length, 0, 'non-admin staff make no waitlist or grant calls');
    assertNoPageErrors(errors);
  } finally {
    await context.close();
  }
}

try {
  await runSignupSuccessFlow();
  await runSignupEmptyInviteFlow();
  await runSignupFailureFlow();
  await runLoginAutoApplyFlow();
  await runBillingPanelFlow();
  await runProfileBadgeFlow();
  await runSocialBadgeFlow();
  await runAdminConsoleFlow();
  await runNonAdminStaffFlow();
  console.log('Early Access browser checks passed: signup/onboarding invite redemption, login auto-apply, Settings Early Access states and offline recovery, profile and social badge rendering, and web-only admin waitlist/grant tools all verified against mocked responses.');
} finally {
  await browser.close();
}
