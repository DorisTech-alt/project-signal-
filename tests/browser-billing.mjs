import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setupAuth } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'billing@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  let billingStatus = { tier: 'free', status: 'none', starts_at: null, ends_at: null };
  let failBilling = false, billingCalls = 0, holdBilling = true, releaseBilling;
  const billingGate = new Promise(resolve => { releaseBilling = resolve; });
  await context.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname; return route.fulfill({ path: path.resolve(root, '.' + (p === '/' ? '/index.html' : p)) }); });
  await context.route(`${backend}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    let body = {};
    try { body = req.postData() ? JSON.parse(req.postData()) : {}; } catch {}
    let data = { data: [] }, status = 200;
    if (url.pathname.endsWith('/device-access')) data = { verified: true };
    else if (url.pathname.endsWith('/auth/v1/user')) data = user;
    else if (url.pathname.endsWith('/product-api')) {
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'individual', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_billing_status') {
        billingCalls++;
        if (holdBilling) await billingGate;
        if (failBilling) { status = 503; data = { error: "Couldn't load your plan." }; }
        else data = { data: billingStatus };
      } else data = { data: [] };
    } else if (url.pathname.endsWith('/public-feed')) data = { data: [] };
    else if (url.pathname.includes('/rest/v1/')) data = [];
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });

  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://localhost/#account');
  await setupAuth(page, 'user');
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();

  const billingRow = page.locator('.settings-row').filter({ hasText: 'Plan & Billing' });
  assert.equal(await billingRow.count(), 1, 'Settings must show a Plan & Billing entry.');
  assert.equal(await billingRow.locator('.settings-plan-badge').count(), 0, 'A free plan must never show a Premium badge.');
  assert.equal(await billingRow.isVisible(), true);

  await billingRow.click();
  await page.getByRole('heading', { name: 'Plan & Billing', exact: true }).waitFor();
  await page.locator('.billing-skeleton').first().waitFor();
  assert.equal(await page.getByText('Payment setup in progress. Purchases are not active yet.', { exact: true }).isVisible(), true, 'Pending payment banner is visible while plans load.');
  assert.equal(await page.locator('.billing-page').isVisible(), true, 'Billing page is never blank while loading.');
  assert.equal(await page.locator('.early-access-panel').count(), 0, 'Plan & Billing must not embed the Early Access block.');
  assert.equal(await page.getByText('Redeem an invite code', { exact: true }).count(), 0, 'Early Access redemption belongs on its own Settings page.');
  holdBilling = false;
  releaseBilling();
  await page.locator('.billing-skeleton-card').first().waitFor({ state: 'detached' });
  const tierCards = page.locator('.billing-tier-card:not(.billing-skeleton-card)');
  assert.equal(await tierCards.count(), 3, 'Billing must render three stacked tier cards.');
  for (const card of await tierCards.all()) {
    assert.equal(await card.isVisible(), true);
    assert.ok((await card.locator('li').count()) <= 6, 'Each tier lists at most six short features.');
  }
  const tierText = await tierCards.allInnerTexts();
  assert.ok(tierText[0].includes('Basic') && tierText[0].includes('Free'));
  assert.ok(tierText[1].includes('Plus') && tierText[1].includes('₦ —') && tierText[1].includes('Price pending'));
  assert.ok(tierText[2].includes('Premium') && tierText[2].includes('₦ —') && tierText[2].includes('Price pending'));
  assert.equal(await page.locator('.billing-current-tier').textContent(), 'Basic Free');
  assert.equal(await page.getByRole('link', { name: 'Manage on Google Play', exact: true }).getAttribute('href'), 'https://play.google.com/store/account/subscriptions?package=ng.projectgoke.app');
  assert.equal(await page.getByRole('button', { name: 'Restore purchases', exact: true }).isDisabled(), true);
  assert.deepEqual((await page.locator('.billing-tier-cta').allTextContents()).map(value => value.trim()), ['Current plan', 'Upgrade to Plus', 'Upgrade to Premium']);
  for (const cta of await page.locator('.billing-tier-cta').all()) {
    assert.equal(await cta.isDisabled(), true, 'Purchase buttons stay disabled while payment setup is pending.');
  }

  const monthly = page.getByRole('button', { name: 'Monthly', exact: true });
  const yearly = page.getByRole('button', { name: 'Yearly', exact: true });
  assert.equal(await monthly.getAttribute('aria-pressed'), 'true');
  await yearly.click();
  assert.equal(await yearly.getAttribute('aria-pressed'), 'true');
  assert.equal(await monthly.getAttribute('aria-pressed'), 'false');
  assert.ok((await tierCards.nth(1).innerText()).includes('Price pending · yearly'), 'The period toggle updates the paid plan cadence.');

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const pageElement = document.querySelector('.billing-page');
      const rect = pageElement?.getBoundingClientRect();
      return {
        documentFits: document.documentElement.scrollWidth <= innerWidth,
        pageFits: Boolean(rect) && rect.left >= -1 && rect.right <= innerWidth + 1,
        cards: document.querySelectorAll('.billing-tier-card:not(.billing-skeleton-card)').length,
      };
    });
    assert.ok(layout.documentFits && layout.pageFits && layout.cards === 3, `Billing layout broke at ${width}px: ${JSON.stringify(layout)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const compactBilling = await page.evaluate(() => {
    const size = selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
    const pending = document.querySelector('.billing-pending-banner');
    return {
      title: size('.settings-detail-heading h2'),
      current: size('.billing-current-tier'),
      tier: size('.billing-tier-card:not(.billing-skeleton-card) h3'),
      price: size('.billing-tier-price'),
      feature: size('.billing-tier-features li'),
      interval: size('.billing-interval button'),
      pendingReadable: Boolean(pending) && parseFloat(getComputedStyle(pending).fontSize) >= 13 && pending.getBoundingClientRect().height < 110,
    };
  });
  assert.ok(compactBilling.title <= 18 && compactBilling.current <= 19 && compactBilling.tier <= 16 && compactBilling.price <= 16 && compactBilling.feature <= 13 && compactBilling.interval <= 13, `Plan & Billing headings and tiers must stay compact: ${JSON.stringify(compactBilling)}`);
  assert.equal(compactBilling.pendingReadable, true, 'The pending-payment banner stays compact and readable without activating purchases.');

  billingStatus = { tier: 'premium', status: 'active', starts_at: new Date().toISOString(), ends_at: '2027-02-15T12:00:00.000Z' };
  await page.getByRole('button', { name: 'Back to Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).locator('.settings-plan-badge').waitFor();
  assert.ok((await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).innerText()).includes('Premium'), 'An active Premium entitlement shows the server-backed badge.');
  await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).click();
  await page.getByRole('heading', { name: 'Plan & Billing', exact: true }).waitFor();
  await page.locator('.billing-tier-card:not(.billing-skeleton-card)').first().waitFor();
  await page.locator('.billing-current-tier').filter({ hasText: 'Premium' }).waitFor();
  assert.equal(await page.locator('.billing-current-tier').textContent(), 'Premium', 'Current plan is read from the server entitlement.');
  assert.ok((await page.locator('.billing-plan-meta').textContent()).includes('Active until'));
  assert.deepEqual((await page.locator('.billing-tier-cta').allTextContents()).map(value => value.trim()), ['Switch via Play Store', 'Manage via Play Store', 'Current plan']);
  assert.equal(await page.locator('.billing-current-tag').count(), 1);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
  });
  await page.getByText("You're offline. Showing your last saved plan.", { exact: true }).waitFor();
  failBilling = true;
  await page.getByRole('button', { name: 'Back to Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).click();
  await page.getByRole('heading', { name: 'Plan & Billing', exact: true }).waitFor();
  await page.locator('.billing-tier-card:not(.billing-skeleton-card)').first().waitFor();
  await page.locator('.billing-current-tier').filter({ hasText: 'Premium' }).waitFor();
  assert.equal(await page.locator('.billing-current-tier').textContent(), 'Premium', 'Offline mode keeps the cached server plan visible.');
  assert.equal(await page.locator('.billing-offline-banner').isVisible(), true);
  failBilling = false;
  billingStatus = { tier: 'plus', status: 'active', starts_at: new Date().toISOString(), ends_at: '2027-02-15T12:00:00.000Z' };
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.dispatchEvent(new Event('online'));
  });
  await page.locator('.billing-offline-banner').waitFor({ state: 'detached' });
  await page.locator('.billing-current-tier').filter({ hasText: 'Plus' }).waitFor();
  assert.equal(await page.locator('.billing-current-tier').textContent(), 'Plus', 'Reconnecting refreshes the plan from the server.');

  await page.evaluate(() => localStorage.removeItem('signal:billing:status:v1'));
  billingStatus = { tier: 'premium', status: 'active', starts_at: new Date().toISOString(), ends_at: '2027-02-15T12:00:00.000Z' };
  failBilling = true;
  await page.getByRole('button', { name: 'Back to Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  assert.equal(await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).locator('.settings-plan-badge').count(), 0, 'A failed or non-Premium plan status never shows a Premium badge.');
  await page.locator('.settings-row').filter({ hasText: 'Plan & Billing' }).click();
  await page.getByRole('heading', { name: 'Plan & Billing', exact: true }).waitFor();
  await page.getByText("Couldn't load your plan. Try again.", { exact: true }).waitFor();
  assert.equal(await page.locator('.billing-tier-card:not(.billing-skeleton-card)').count(), 3, 'Tier cards stay visible when plan status fails.');
  assert.equal(await page.getByText('Payment setup in progress. Purchases are not active yet.', { exact: true }).isVisible(), true);
  failBilling = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.locator('.billing-inline-error').waitFor({ state: 'detached' });
  await page.locator('.billing-current-tier').filter({ hasText: 'Premium' }).waitFor();
  assert.equal(await page.locator('.billing-current-tier').textContent(), 'Premium');
  assert.ok(billingCalls >= 5, 'Billing status is fetched from the server across states.');

  assert.deepEqual(errors, []);
  await browser.close();
} catch (error) {
  await browser.close();
  throw error;
}
