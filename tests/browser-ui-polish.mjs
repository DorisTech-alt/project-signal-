import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = { id: '10000000-0000-4000-8000-000000000002', email: 'polish@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  const token = ['e30', Buffer.from(JSON.stringify({ sub: user.id, role: 'authenticated', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000002' })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user };
  await context.addInitScript(({ session, key }) => {
    localStorage.setItem('signal:introduction:v1', 'done');
    localStorage.setItem(key, JSON.stringify(session));
    window.androidBridge = {};
    window.__screenshotRoutes = [];
    window.__screenshotsAllowed = true;
    window.__notificationPermission = 'denied';
    window.__notificationAppEnabled = false;
    window.__notificationOpens = 0;
    const headers = [
      { name: 'Screenshot', methods: [{ name: 'isAllowed', rtype: 'promise' }, { name: 'setAllowed', rtype: 'promise' }, { name: 'setProtectedForRoute', rtype: 'promise' }] },
      { name: 'PushNotifications', methods: [{ name: 'checkPermissions', rtype: 'promise' }, { name: 'requestPermissions', rtype: 'promise' }, { name: 'addListener', rtype: 'promise' }, { name: 'removeAllListeners', rtype: 'promise' }, { name: 'createChannel', rtype: 'promise' }, { name: 'register', rtype: 'promise' }, { name: 'unregister', rtype: 'promise' }] },
      { name: 'NotificationSettings', methods: [{ name: 'getSettings', rtype: 'promise' }, { name: 'openSettings', rtype: 'promise' }] },
      { name: 'SignalUnlock', methods: [{ name: 'authenticate', rtype: 'promise' }] },
      { name: 'SignalFeedback', methods: [{ name: 'pulse', rtype: 'promise' }] },
    ];
    window.Capacitor = {
      PluginHeaders: headers,
      getPlatform: () => 'android',
      isPluginAvailable: name => headers.some(plugin => plugin.name === name),
      nativePromise: async (plugin, method, options) => {
        if (plugin === 'Screenshot') {
          if (method === 'isAllowed') return { allowed: window.__screenshotsAllowed };
          if (method === 'setAllowed') { window.__screenshotsAllowed = Boolean(options?.allowed); return { allowed: window.__screenshotsAllowed }; }
          if (method === 'setProtectedForRoute') {
            const routeName = options?.routeName ?? null;
            window.__screenshotRoutes.push(routeName);
            return { protected: !window.__screenshotsAllowed || ['kyc', 'kyc-correction', 'otp', 'password', 'payment', 'seed-phrase', 'lock'].includes(routeName) };
          }
        }
        if (plugin === 'NotificationSettings') {
          if (method === 'getSettings') return { appEnabled: window.__notificationAppEnabled, account: true, activity: false, messages: true, reminders: false };
          if (method === 'openSettings') {
            window.__notificationOpens++;
            window.__notificationPermission = 'granted';
            window.__notificationAppEnabled = true;
            return {};
          }
          return {};
        }
        if (plugin === 'PushNotifications') {
          if (method === 'checkPermissions' || method === 'requestPermissions') return { receive: window.__notificationPermission };
          if (method === 'addListener') return { remove: async () => {} };
          return {};
        }
        return {};
      },
    };
  }, { session, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });

  const date = new Date().toISOString();
  const groups = [
    { id: '90000000-0000-4000-8000-000000000001', slug: 'signal-service-community', name: 'General Service Community', description: 'Shared local group.', rules: 'Be respectful.', category_key: 'General services', access_type: 'open', created_at: date },
    { id: '90000000-0000-4000-8000-000000000002', slug: 'developers', name: 'Developers', description: 'Software builders.', rules: 'Be respectful.', category_key: 'Technology', access_type: 'open', created_at: date },
    { id: '90000000-0000-4000-8000-000000000003', slug: 'student-groups', name: 'Student Groups', description: 'Campus discussions.', rules: 'Be respectful.', category_key: 'Learning', access_type: 'open', created_at: date },
  ];
  await context.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname; return route.fulfill({ path: path.resolve(root, '.' + (p === '/' ? '/index.html' : p)) }); });
  await context.route(`${backend}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    const body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {};
    let data = { data: [] };
    if (url.pathname.endsWith('/device-access')) data = { verified: true };
    else if (url.pathname.endsWith('/auth/v1/user')) data = user;
    else if (url.pathname.endsWith('/public-feed')) {
      if (body.feed === 'community_directory') data = { data: groups };
    } else if (url.pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['admin'], aal: 'aal2' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true } };
      else if (body.action === 'get_operations_queue') data = { data: { reports: [], privacyRequests: [], audit: [] } };
      else if (body.action === 'get_product_review_queue') data = { data: { roles: ['admin'] } };
      else if (body.action === 'get_my_community_occupation_access') data = { data: { eligible: false, occupation: null, category: null, requests: [] } };
      else if (body.action === 'get_sponsor_review_queue') data = { data: { requests: [] } };
      else data = { data: {} };
    } else if (url.pathname.endsWith('/messaging-api')) data = { data: [] };
    else if (url.pathname.includes('/rest/v1/')) data = [];
    await route.fulfill({ json: data });
  });

  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));

  const button = name => page.getByRole('button', { name, exact: true });
  const nav = async name => { await button('Open navigation').click(); await page.locator('.side-nav').getByRole('button', { name, exact: true }).click(); };
  await page.goto('https://localhost/#account');
  await page.locator('#boot-splash').waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  const staffButtons = await page.getByRole('button', { name: /Staff tools/ }).allTextContents();
  assert.equal(staffButtons.length, 0, `Admin staff tools must not appear in the APK: ${JSON.stringify(staffButtons)}`);
  assert.equal(await page.getByRole('heading', { name: 'Administration', exact: true }).count(), 0);
  await page.locator('.settings-row').filter({ hasText: /^Notifications/ }).click();
  await page.getByRole('heading', { name: 'Notifications', exact: true }).waitFor();
  await page.locator('.page-heading').waitFor({ state: 'detached' });
  await page.getByText('Device notifications are off', { exact: true }).waitFor();
  assert.equal(await page.locator('.settings-detail-page').getByText(/Android|Choose whether|supported Android|app switcher/i).count(), 0, 'Notifications must not expose system copy');
  const rowLayout = await page.locator('.settings-notification-category').first().evaluate(row => {
    const copy = row.querySelector('span');
    const toggle = row.querySelector('button[role="switch"]');
    if (!copy || !toggle) return null;
    const rowBox = row.getBoundingClientRect();
    const copyBox = copy.getBoundingClientRect();
    const toggleBox = toggle.getBoundingClientRect();
    return {
      display: getComputedStyle(row).display,
      horizontal: copyBox.right <= toggleBox.left,
      centered: Math.abs((toggleBox.top + toggleBox.bottom) / 2 - (rowBox.top + rowBox.bottom) / 2) <= 2,
      rowHeight: rowBox.height,
    };
  });
  assert.ok(rowLayout && rowLayout.display === 'flex' && rowLayout.horizontal && rowLayout.centered && rowLayout.rowHeight >= 48, `Notification rows must be horizontal with centered switches: ${JSON.stringify(rowLayout)}`);
  assert.equal(await page.getByRole('button', { name: 'Open system settings', exact: true }).count(), 1, 'Only one system settings button appears');
  assert.equal(await page.locator('.settings-notification-controls button[role="switch"]').count(), 4, 'Notification categories render mobile switches');
  assert.equal(await page.locator('.settings-notification-controls .settings-toggle-track').count(), 4);
  assert.equal(await page.locator('.settings-notification-controls input[type="checkbox"]').count(), 0, 'Raw checkboxes are replaced');
  await button('Open system settings').click();
  await page.waitForFunction(() => window.__notificationOpens === 1);
  await page.locator('.settings-permission-card').waitFor({ state: 'detached' });
  assert.equal(await page.getByText('Device notifications are off', { exact: true }).count(), 0, 'Choosing permission updates the permission card immediately');
  await button('Back to Settings').click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.locator('.settings-row').filter({ hasText: /^Appearance & interaction/ }).click();
  await page.getByRole('heading', { name: 'Appearance & interaction', exact: true }).waitFor();
  await page.getByText('Vibrate on tap.', { exact: true }).waitFor();
  assert.equal(await page.locator('.settings-detail-page').getByText(/Motion follows|supported Android/i).count(), 0, 'Appearance must not expose device/developer copy');
  assert.equal(await page.getByRole('switch', { name: 'Touch feedback', exact: true }).count(), 1, 'Touch feedback uses the shared pill switch');
  assert.equal(await page.locator('.settings-detail-page input[type="checkbox"]').count(), 0);
  await button('Back to Settings').click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();

  await page.locator('.settings-row').filter({ hasText: /^Privacy & controls/ }).click();
  await page.getByRole('heading', { name: 'Privacy & controls', exact: true }).waitFor();
  const allowScreenshots = page.getByRole('switch', { name: 'Allow screenshots', exact: true });
  await allowScreenshots.waitFor();
  assert.equal(await allowScreenshots.isChecked(), true, 'Screenshots default to allowed unless the user turns them off');
  assert.equal(await page.getByText('Turn off to block screenshots. Verification, codes and payment screens stay protected either way.', { exact: true }).count(), 1, 'Screenshot settings explain the selective default protection');
  await button('Back to Settings').click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();

  await button('Open navigation').click();
  await page.locator('#primary-navigation').getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('button', { name: 'Watch the introduction', exact: true }).click();
  await page.getByRole('heading', { name: 'Find help, close to home.', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Create an account', exact: true }).count(), 0, 'Replaying introduction must not expose pre-login account creation');
  assert.equal(await page.getByRole('button', { name: /Log in/ }).count(), 0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('heading', { name: 'Make useful connections.', exact: true }).waitFor();
  await button('Close introduction').click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  assert.equal(await page.locator('.intro-overlay').count(), 0, 'Closing replay returns to the authenticated screen');

  await nav('Earn');
  await page.waitForFunction(() => window.__screenshotRoutes.includes('earn'));
  assert.equal(await page.evaluate(() => window.__screenshotRoutes.includes('payment')), false, 'Earn browsing must not force payment screenshot protection');
  assert.equal(await page.evaluate(() => window.__screenshotsAllowed), true, 'Earn respects the Allow screenshots setting');
  const amountInput = page.locator('input[name="amountNaira"]');
  await amountInput.waitFor();
  await amountInput.focus();
  await page.waitForFunction(() => window.__screenshotRoutes.at(-1) === 'payment');
  assert.equal(await page.evaluate(() => window.__screenshotRoutes.includes('payment')), true, 'Payout entry protects the withdrawal form while it holds focus');
  await amountInput.evaluate(element => element.blur());
  await page.waitForFunction(() => window.__screenshotRoutes.at(-1) === null);
  assert.equal(await amountInput.evaluate(element => element === document.activeElement), false, 'Payout protection releases when the withdrawal form loses focus');

  await nav('Communities');
  await page.getByText('Showing 3 of 3 groups', { exact: true }).waitFor();
  assert.equal(await page.locator('select[aria-label="Filter groups by category"]').count(), 0, 'Communities uses light-theme chips instead of a native dark select');
  assert.equal(await page.locator('.community-category-chip').count(), 4);
  await page.locator('.community-category-chip').filter({ hasText: 'Technology' }).click();
  await page.getByText('Showing 1 of 3 groups', { exact: true }).waitFor();
  await page.locator('.community-category-chip').filter({ hasText: 'All categories' }).click();
  await page.getByText('Showing 3 of 3 groups', { exact: true }).waitFor();

  // Explore now opens straight on its search toolbar with no promo card.
  await nav('Explore');
  await page.getByRole('heading', { name: 'Explore needs', exact: true }).waitFor();
  await page.getByPlaceholder('Search approved summaries').waitFor();
  assert.equal(await page.locator('.compact-section-head').count(), 0, 'Explore no longer shows a promo card');
  assert.equal(await page.getByText('Reviewed and privacy-checked.', { exact: true }).count(), 0, 'Explore promo copy is removed');
  assert.equal(await page.locator('.explore-intro').count(), 0, 'Explore has no oversized promo hero card');
  await page.getByRole('heading', { name: 'No approved summaries yet', exact: true }).waitFor();
  assert.equal(await page.getByText('We will not add sample requests to make the page look busy.', { exact: false }).count(), 0, 'Explore empty state copy is compact');
  assert.equal(await page.getByText('No live discovery service is connected.', { exact: false }).count(), 0, 'Explore empty state drops developer copy');

  // Privacy goes straight to the request controls with no promo card.
  await nav('Privacy & controls');
  await page.getByRole('heading', { name: 'Privacy & controls', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Submit a privacy request', exact: true }).waitFor();
  assert.equal(await page.locator('.compact-section-head').count(), 0, 'Privacy no longer shows a promo card');
  assert.equal(await page.getByText('Manage contact sharing and privacy requests.', { exact: true }).count(), 0, 'Privacy promo copy is removed');
  assert.equal(await page.locator('.privacy-hero').count(), 0, 'Privacy has no oversized promo hero card');

  for (const [label, heading] of [['Trust & safety', 'Report concerns'], ['News', 'Reviewed news']]) {
    await nav(label);
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    assert.equal(await page.locator('.compact-section-head').count(), 1, `${label} uses a compact heading`);
    assert.equal(await page.locator('.privacy-hero,.trust-banner,.explore-intro').count(), 0, `${label} has no oversized promo hero card`);
  }
  await button('Open account and sign-in').click();
  await page.locator('.settings-row').filter({ hasText: /^Verification/ }).click();
  await page.waitForFunction(() => window.__screenshotRoutes.includes('kyc'));
  assert.equal(await page.evaluate(() => window.__screenshotsAllowed), true);
  await page.getByRole('button', { name: 'Back to Settings', exact: true }).click();

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Overflow at ${width}px`);
  }
  assert.deepEqual(errors, []);
  console.log('UI polish browser checks passed: mobile notification switches, APK staff-tool removal, authenticated dismissible introduction replay, Earn screenshot setting respected, light-theme community category chips and compact section headers. All backend responses are fixtures.');
} finally { await browser.close(); }
