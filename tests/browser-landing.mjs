import path from 'node:path';
import { stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');

const root = fileURLToPath(new URL('../dist-landing/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let checks = 0;

async function attachRoutes(context, state) {
  await context.route('https://localhost/**', async (route) => {
    const url = new URL(route.request().url());
    const relative = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.resolve(root, '.' + relative);
    if (!filePath.startsWith(path.resolve(root))) return route.fulfill({ status: 403, body: '' });
    try {
      const info = await stat(filePath);
      if (!info.isFile()) throw new Error('not a file');
      return route.fulfill({ path: filePath });
    } catch {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' });
    }
  });
  await context.route(`${backend}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/rest/v1/rpc/join_waitlist')) {
      let body = {};
      try { body = request.postData() ? JSON.parse(request.postData()) : {}; } catch {}
      state.waitlistCalls.push(body);
      if (state.gate) await state.gate;
      const reply = state.waitlistReply;
      return route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body) });
    }
    state.unexpectedRequests.push(url.pathname);
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'unexpected backend request' }) });
  });
}

function newBackendState() {
  return {
    waitlistReply: { status: 200, body: { status: 'joined' } },
    waitlistCalls: [],
    unexpectedRequests: [],
    gate: null,
    release: null,
  };
}

try {
  // Desktop: structure, content, mockups, nav, form states, legal pages and reveal behaviour.
  const desktopState = newBackendState();
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
  await attachRoutes(desktop, desktopState);
  const page = await desktop.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
  });
  await page.goto('https://localhost/', { waitUntil: 'load' });
  await page.locator('#landing-root h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.fonts.check('600 16px Manrope'));
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  assert.ok(bodyFont.includes('Manrope') && !/\bInter\b/i.test(bodyFont), 'Landing must use Manrope only.');
  checks += 3;

  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('reveal-ready')), true, 'Scroll reveal must initialise when motion is allowed.');
  const revealCount = await page.locator('[data-reveal]').count();
  assert.ok(revealCount >= 15, 'Scroll reveal must cover the landing sections.');
  assert.ok(await page.locator('[data-reveal]:not(.is-visible)').count() > 0, 'Below-fold content starts hidden before scrolling.');
  checks += 3;

  const order = await page.evaluate((selectors) => {
    const all = [...document.querySelectorAll('*')];
    return selectors.map((selector) => all.indexOf(document.querySelector(selector)));
  }, ['.site-header', '.hero', '#features', '#how-it-works', '#trust', '.roles', '#waitlist', '.site-footer']);
  assert.ok(order.every((value) => value >= 0), 'Every required landing section must exist.');
  assert.ok(order.every((value, index) => index === 0 || value > order[index - 1]), `Required landing section order is wrong: ${order.join(',')}`);
  assert.equal(await page.evaluate(() => document.querySelector('#features').contains(document.querySelector('#sponsor'))), true, 'Sponsor Portal must be one of the feature blocks.');
  const headings = await page.locator('main h2').allTextContents();
  assert.deepEqual(headings.map((text) => text.trim()), [
    'Our name and mission',
    'Built for Nigeria and Africa',
    'A closer look across the app',
    'From sign-up to your first connection',
    'Built for trust and safety',
    'What each role gets',
    'Be among the first on Project Goke',
  ]);
  checks += 3;

  const mockups = await page.evaluate(() => [...document.querySelectorAll('[data-mockup]')].map((node) => node.dataset.mockup));
  assert.deepEqual(mockups, [
    'home', 'services-markets', 'student-community', 'career-linkup', 'social-feed', 'news',
    'sponsor-portal', 'earn-crypto', 'billing', 'splash', 'communities', 'settings-notifications', 'edit-profile',
  ]);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-mockup] .device-screen')].every((screen) => {
    const rect = screen.getBoundingClientRect();
    return rect.width > 80 && rect.height > 180 && screen.textContent.trim().length > 20;
  })), true);
  assert.equal(await page.locator('[data-mockup] img').count(), 0, 'Mockups must render in code without broken screenshot images.');
  checks += 3;

  const text = await page.locator('body').innerText();
  assert.doesNotMatch(text, /\b(?:servers?|devices?|backend|RPC|entitlements?)\b/i);
  const brandMotto = 'Awaken. Arise. Impact.';
  const brandAim = 'To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.';
  const brandMeaning = 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.';
  assert.equal(await page.locator('#about .mission-card').count(), 1, 'Mission section must contain one bounded card.');
  assert.ok(text.includes(brandMotto) && text.includes(brandAim) && text.includes(brandMeaning), 'Landing mission section must show the exact motto, aim and Yoruba name meaning.');
  checks += 2;
  assert.ok(text.includes('When you join with an invite code, your account can receive an Early Supporter thank-you package: Early Supporter badge on your profile, Priority verification, Optional Plus trial days, Limited boost credits. These are thank-you extras—not a guaranteed paid product, payout, or investment. Perks are added automatically to your account once your invite code is redeemed.'));
  for (const marker of [
    'Built for Nigeria and Africa', 'Barbers', 'Hairdressers', 'Wig sellers', 'Phone repair', 'Plumbers',
    'Electricians', 'Vulcanizers', 'Dispatch riders', 'Gadget & electronics sellers',
    'hairdresser or pedicurist', 'verified student', 'consent-gated chat', 'frontend developer', 'mobile developer',
    'Recruiters and company owners', 'photo viewer', 'like, comment, share or save', 'Only verified reporters',
    'student and regular news', 'companies, churches, mosques, traditional rulers and Obas, and international sponsors',
    'Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000',
    'non-custodial wallet', 'Paid surveys', 'learn-to-earn', 'Flexible third-party variable APY', 'No guaranteed returns',
    'Basic is free', 'Plus and Premium are optional', 'Choose your role', 'Get verified', 'Connect and join in',
    'Earn, promote or sponsor', 'Private verification evidence', 'Consent-gated contact', 'City or area only',
    'Organised communities', 'Screenshot protection toggle', 'Private account reviews', 'Early Supporter badge',
    'thank-you extras—not a guaranteed paid product, payout, or investment', 'Proudly Nigerian, Built for Africa',
    'Features', 'How it works', 'Trust & safety', 'Sponsor Portal',
  ]) {
    assert.ok(text.toLowerCase().includes(marker.toLowerCase()), `Landing copy is missing: ${marker}`);
    checks += 1;
  }
  assert.equal(await page.getByRole('link', { name: 'Join the early access waitlist', exact: true }).count(), 1);
  assert.equal(await page.getByRole('link', { name: 'See how it works', exact: true }).count(), 1);
  checks += 2;

  const deadAnchors = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')]
    .map((link) => link.getAttribute('href'))
    .filter((href) => href === '#' || (href.length > 1 && !document.getElementById(href.slice(1)))));
  assert.deepEqual(deadAnchors, [], `Anchor links must resolve: ${deadAnchors.join(', ')}`);
  const footerLinks = await page.locator('.site-footer a').evaluateAll((links) => links.map((link) => ({ label: link.textContent.trim(), href: link.getAttribute('href') })));
  for (const label of ['Privacy Policy', 'Terms', 'Contact']) {
    assert.ok(footerLinks.some((link) => link.label === label && link.href?.endsWith('.html')), `Footer must link ${label} to a real page.`);
  }
  assert.equal(await page.locator('.site-footer img, .site-footer a[href="#"]').count(), 0);
  checks += 4;

  // Waitlist field contract and client validation.
  assert.equal(await page.locator('#waitlist-email').getAttribute('type'), 'email');
  assert.equal(await page.locator('#waitlist-email').getAttribute('required'), '');
  assert.equal(await page.locator('#waitlist-name').getAttribute('required'), null);
  assert.equal(await page.locator('#waitlist-state').getAttribute('required'), null);
  assert.equal(await page.locator('#waitlist-referral').getAttribute('required'), null);
  assert.equal(await page.locator('#waitlist-country').inputValue(), 'NG');
  assert.deepEqual(await page.locator('#waitlist-role option').allTextContents(), ['Student', 'Regular', 'Provider/Business', 'News Reporter', 'Sponsor/Benefactor']);
  assert.equal(await page.locator('#waitlist-consent').getAttribute('required'), '');
  checks += 7;

  await page.locator('.waitlist-submit').click();
  assert.equal(await page.locator('#waitlist-email-error').innerText(), 'Enter your email address.');
  assert.equal(await page.locator('#waitlist-consent-error').innerText(), 'Please agree to be contacted about early access.');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'waitlist-email');
  assert.equal(desktopState.waitlistCalls.length, 0, 'Invalid client input must not call the RPC.');
  await page.locator('#waitlist-email').fill('not-an-email');
  await page.locator('#waitlist-state').fill('L');
  await page.locator('#waitlist-referral').fill('A');
  await page.locator('.waitlist-submit').click();
  assert.equal(await page.locator('#waitlist-email-error').innerText(), 'Enter a valid email address.');
  assert.equal(await page.locator('#waitlist-state-error').innerText(), 'Enter a state or region between 2 and 60 characters.');
  assert.equal(await page.locator('#waitlist-referral-error').innerText(), 'Referral codes are 2 to 40 characters.');
  checks += 6;

  await page.locator('#waitlist-email').fill('ada@example.com');
  await page.locator('#waitlist-name').fill('Ada Okafor');
  await page.locator('#waitlist-role').selectOption('provider');
  await page.locator('#waitlist-state').fill('Lagos');
  await page.locator('#waitlist-referral').fill('signal-ab12');
  await page.locator('#waitlist-consent').check();
  desktopState.gate = new Promise((resolve) => { desktopState.release = resolve; });
  desktopState.waitlistReply = { status: 200, body: { status: 'joined' } };
  await page.locator('.waitlist-submit').click();
  await page.waitForFunction(() => document.querySelector('.waitlist-submit')?.disabled === true);
  assert.equal(await page.locator('.waitlist-submit').innerText(), 'Joining the waitlist…');
  assert.equal(await page.locator('#waitlist-email').isDisabled(), true);
  assert.equal(await page.locator('#waitlist-consent').isDisabled(), true);
  desktopState.release();
  desktopState.gate = null;
  await page.locator('[data-waitlist-state="success"]').waitFor();
  assert.equal(await page.locator('.waitlist-confirmation').innerText(), "You're on the waitlist. We'll send your early access invite soon.");
  assert.equal(desktopState.waitlistCalls.length, 1);
  assert.deepEqual(desktopState.waitlistCalls[0], {
    p_email: 'ada@example.com',
    p_name: 'Ada Okafor',
    p_role_intent: 'provider',
    p_state: 'Lagos',
    p_country: 'NG',
    p_referral_code: 'SIGNAL-AB12',
    p_consent: true,
  });
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some((key) => key.includes('auth-token'))), false, 'Waitlist submission must not persist an auth session.');
  checks += 7;

  // Duplicate state, server field errors, generic error and offline state.
  await page.getByRole('button', { name: 'Use a different email', exact: true }).click();
  desktopState.waitlistReply = { status: 200, body: [{ status: 'already_on_waitlist' }] };
  await page.locator('#waitlist-email').fill('ada@example.com');
  await page.locator('#waitlist-consent').check();
  await page.locator('.waitlist-submit').click();
  await page.locator('[data-waitlist-state="duplicate"]').waitFor();
  const duplicateCopy = await page.locator('.waitlist-confirmation').innerText();
  assert.ok(duplicateCopy.includes('already on the early access waitlist') && duplicateCopy.includes('batch opens'), 'Duplicate email must show a distinct message.');
  checks += 2;

  await page.getByRole('button', { name: 'Use a different email', exact: true }).click();
  desktopState.waitlistReply = { status: 400, body: { code: 'P0001', message: 'invalid_waitlist_email', details: null, hint: null } };
  await page.locator('#waitlist-email').fill('other@example.com');
  await page.locator('#waitlist-consent').check();
  await page.locator('.waitlist-submit').click();
  await page.locator('#waitlist-email-error').waitFor();
  assert.equal(await page.locator('#waitlist-email-error').innerText(), 'Enter a valid email address.');
  assert.equal(await page.locator('.waitlist-form').isVisible(), true, 'Server field errors keep the form visible.');
  checks += 2;

  desktopState.waitlistReply = { status: 500, body: { message: 'server unavailable', details: null, hint: null, code: '500' } };
  await page.locator('.waitlist-submit').click();
  await page.locator('.waitlist-alert').waitFor();
  assert.equal(await page.locator('.waitlist-alert').innerText(), "We couldn't add you to the waitlist. Try again.");
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
  });
  await page.locator('.waitlist-offline').waitFor();
  const callsBeforeOffline = desktopState.waitlistCalls.length;
  await page.locator('.waitlist-submit').click();
  await page.locator('.waitlist-alert').filter({ hasText: "You're offline. Check your connection and try again." }).waitFor();
  assert.equal(desktopState.waitlistCalls.length, callsBeforeOffline, 'Offline submissions must not send an RPC.');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.dispatchEvent(new Event('online'));
  });
  await page.locator('.waitlist-offline').waitFor({ state: 'detached' });
  checks += 5;

  // Reveal on scroll and reduced-motion override.
  await page.locator('#waitlist').scrollIntoViewIfNeeded();
  await page.locator('.waitlist-form-wrap.is-visible').waitFor();
  assert.equal(await page.locator('.waitlist-form-wrap').evaluate((node) => getComputedStyle(node).opacity), '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedOpacity = await page.evaluate(() => {
    const hidden = document.querySelector('[data-reveal]:not(.is-visible)');
    return hidden ? getComputedStyle(hidden).opacity : '1';
  });
  assert.equal(reducedOpacity, '1', 'Reduced motion must show content without reveal transforms.');
  checks += 2;

  // Legal pages have real destinations and load local assets.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.site-footer').getByRole('link', { name: 'Privacy Policy', exact: true }).click();
  await page.getByRole('heading', { name: 'Privacy summary', exact: true }).waitFor();
  assert.ok(page.url().endsWith('/legal/privacy.html'));
  const privacyText = await page.locator('main').innerText();
  assert.ok(privacyText.includes(brandMeaning) && privacyText.includes('Project Goke') && !privacyText.includes('Project Signal'), 'Privacy summary must show the Project Goke name meaning.');
  checks += 1;
  assert.equal(await page.evaluate(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0)), true);
  await page.getByRole('link', { name: 'Terms', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Early access terms', exact: true }).waitFor();
  assert.ok(page.url().endsWith('/legal/terms.html'));
  await page.getByRole('link', { name: 'Contact', exact: true }).first().click();
  await page.getByRole('heading', { name: 'Contact Project Goke', exact: true }).waitFor();
  assert.ok(page.url().endsWith('/legal/contact.html'));
  assert.equal(await page.getByRole('link', { name: 'Open the Project Goke issue tracker', exact: true }).getAttribute('href'), 'https://github.com/DorisTech-alt/project-signal-/issues');
  assert.equal(await page.locator('a[href^="mailto:"]').count(), 0, 'Contact page must not invent an email address.');
  await page.getByRole('link', { name: 'Join the early access waitlist', exact: true }).click();
  await page.locator('#waitlist .waitlist-form').waitFor();
  assert.ok(page.url().endsWith('#waitlist'));
  checks += 10;

  // Desktop navigation and no overflow.
  assert.equal(await page.locator('.nav-toggle').isVisible(), false);
  assert.equal(await page.locator('#primary-navigation').isVisible(), true);
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    assert.equal(fits, true, `Landing page overflows horizontally at ${width}px.`);
    checks += 1;
  }
  assert.deepEqual(errors, [], `Landing page emitted browser errors: ${errors.join(' | ')}`);
  assert.deepEqual(desktopState.unexpectedRequests, [], `Landing page made unexpected backend requests: ${desktopState.unexpectedRequests.join(', ')}`);
  checks += 2;
  await desktop.close();

  // Reduced motion from the start: no reveal class and all content visible.
  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
  const reducedState = newBackendState();
  await attachRoutes(reducedContext, reducedState);
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto('https://localhost/', { waitUntil: 'load' });
  await reducedPage.locator('#landing-root h1').waitFor();
  assert.equal(await reducedPage.evaluate(() => document.documentElement.classList.contains('reveal-ready')), false, 'Reduced motion must skip scroll reveal initialisation.');
  assert.equal(await reducedPage.locator('[data-reveal]').first().evaluate((node) => getComputedStyle(node).opacity), '1');
  checks += 2;
  await reducedContext.close();

  // Mobile: referral prefill, menu behaviour, responsive layout at 390 and 320.
  const mobileState = newBackendState();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await attachRoutes(mobile, mobileState);
  const mobilePage = await mobile.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', (error) => mobileErrors.push(error.message));
  await mobilePage.goto('https://localhost/?ref=signal-ab12', { waitUntil: 'load' });
  await mobilePage.locator('#landing-root h1').waitFor();
  assert.equal(await mobilePage.locator('#waitlist-referral').inputValue(), 'SIGNAL-AB12', 'The ?ref= query must prefill the referral field.');
  checks += 1;

  assert.equal(await mobilePage.locator('.nav-toggle').isVisible(), true);
  assert.equal(await mobilePage.locator('#primary-navigation').isVisible(), false);
  await mobilePage.locator('.nav-toggle').click();
  assert.equal(await mobilePage.locator('.nav-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(await mobilePage.locator('#primary-navigation').isVisible(), true);
  await mobilePage.locator('#primary-navigation').getByRole('link', { name: 'Features', exact: true }).click();
  assert.equal(await mobilePage.locator('.nav-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(await mobilePage.locator('#primary-navigation').isVisible(), false);
  assert.equal(await mobilePage.evaluate(() => window.location.hash), '#features');
  await mobilePage.locator('.nav-toggle').click();
  await mobilePage.keyboard.press('Escape');
  assert.equal(await mobilePage.locator('#primary-navigation').isVisible(), false);
  checks += 7;

  for (const width of [390, 375, 320]) {
    await mobilePage.setViewportSize({ width, height: 800 });
    await mobilePage.evaluate(() => window.scrollTo(0, 0));
    const layout = await mobilePage.evaluate(() => {
      const card = document.querySelector('.waitlist-card')?.getBoundingClientRect();
      const phone = document.querySelector('.device--hero .device-frame')?.getBoundingClientRect();
      return {
        fits: document.documentElement.scrollWidth <= window.innerWidth,
        cardFits: Boolean(card) && card.left >= -1 && card.right <= window.innerWidth + 1,
        phoneFits: Boolean(phone) && phone.left >= -1 && phone.right <= window.innerWidth + 1,
      };
    });
    assert.ok(layout.fits && layout.cardFits && layout.phoneFits, `Mobile layout broke at ${width}px: ${JSON.stringify(layout)}`);
    await mobilePage.locator('.nav-toggle').click();
    const navFits = await mobilePage.evaluate(() => {
      const rect = document.querySelector('#primary-navigation')?.getBoundingClientRect();
      return Boolean(rect) && rect.left >= -1 && rect.right <= window.innerWidth + 1;
    });
    assert.equal(navFits, true, `Mobile navigation overlays outside the viewport at ${width}px.`);
    await mobilePage.keyboard.press('Escape');
    checks += 2;
  }
  assert.deepEqual(mobileErrors, [], `Mobile landing emitted errors: ${mobileErrors.join(' | ')}`);
  checks += 1;
  await mobile.close();

  console.log(`Landing browser tests passed: ${checks} checks across desktop, reduced-motion and mobile viewports covering section order, all 13 code-rendered mockups, waitlist validation/loading/success/duplicate/error/offline states, legal links, navigation and overflow.`);
} finally {
  await browser.close();
}
