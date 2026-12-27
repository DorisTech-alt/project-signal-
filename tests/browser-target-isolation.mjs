import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const failures = [];

// Include lazy chunks even if a guest never navigates to their screens.
const scripts = (await readdir(root, { recursive: true })).filter(file => file.endsWith('.js'));
assert.ok(scripts.length, 'Expected built APK scripts in dist');
const webOnly = /\b(?:get_operations_queue|get_product_review_queue|get_sponsor_review_queue|review_(?:sponsor_request|news_reporter|student_verification|privacy_request|service_listing|service_review|news_submission|earning_campaign|campaign_application|campaign_evidence|campaign_appeal|community_occupation_request|payout)|get_sponsor_workspace|save_sponsor_profile|create_sponsor_request|sponsor-organisation|sponsor-benefactor-type|sponsor-support-type|sponsor-item|Save sponsor profile|My Sponsor Space)\b/g;
for (const file of scripts) {
  const matches = (await readFile(path.join(root, file), 'utf8')).match(webOnly);
  if (matches) failures.push(`${file} contains web-only features: ${[...new Set(matches)].join(', ')}`);
}

const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const viewport = { width: 390, height: 844 };
  const context = await browser.newContext({ viewport, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => {
    localStorage.setItem('signal:introduction:v1', 'done');
    window.addEventListener('signal:ready', () => {
      window.splashAtReady = !!document.querySelector('#boot-splash') && document.querySelector('#root').inert;
    }, { once: true });
  });
  // Hold the modules so even a fast launch exposes the real initial paint.
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await context.route('https://localhost/**', async route => {
    const name = new URL(route.request().url()).pathname;
    if (name.endsWith('.js')) await gate;
    return route.fulfill({ path: path.resolve(root, '.' + (name === '/' ? '/index.html' : name)) });
  });
  const date = new Date().toISOString();
  const item = {
    id: '81000000-0000-4000-8000-000000000002', sponsor_name: 'Northern Tech Foundation', benefactor_type: 'Individual',
    item_title: 'Desktop computers', quantity: '6 units', institution_name: 'Kano Model Secondary School', state_name: 'Kano',
    category: 'Technology', support_type: 'Equipment', target_country: 'Nigeria', currency: 'USD', estimated_value_kobo: 24000000,
    status: 'approved', published_at: date, fulfilled_at: null, has_photo: false,
  };
  await context.route(`${backend}/**`, route => {
    const req = route.request();
    const showcase = req.url().endsWith('/public-feed') && req.postDataJSON()?.feed === 'sponsor_showcase_feed';
    return route.fulfill({ json: { data: showcase ? [item] : [] } });
  });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(error.message));
  await page.goto('https://localhost/#sponsor', { waitUntil: 'commit' });
  const splash = page.locator('#boot-splash');
  await splash.waitFor();
  assert.deepEqual(await splash.boundingBox(), { x: 0, y: 0, ...viewport });
  const background = await splash.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.backgroundImage];
  });
  if (background[0] !== 'rgb(16, 47, 45)' || background[1] !== 'none') failures.push(`Expected solid #102f2d splash, got ${background}`);
  if (await splash.locator('[class*="orbit"], [class*="ring"]').count()) failures.push('Remove splash orbits and rings');
  for (const text of ['WELCOME TO', 'Project Signal', 'Find your next opportunity.', 'Getting things ready']) {
    assert.ok(await splash.getByText(text, { exact: true }).isVisible(), `Missing splash copy: ${text}`);
  }
  const bar = await splash.locator('.boot-track, progress, [role="progressbar"]').first().boundingBox();
  assert.ok(bar && bar.width > bar.height && bar.height > 0, 'Expected a visible horizontal progress bar');
  release();
  await splash.waitFor({ state: 'detached', timeout: 4000 });
  assert.equal(await page.evaluate(() => window.splashAtReady), true, 'Splash should block interaction until signal:ready');
  assert.equal(await page.locator('#root').evaluate(el => el.inert), false);

  const main = page.getByRole('main');
  await main.getByText(item.item_title).first().waitFor({ timeout: 5000 });
  if (!await main.getByText('Impact Showcase', { exact: true }).first().isVisible()) failures.push('Missing Impact Showcase on #sponsor');
  const link = main.getByRole('link', { name: 'Become a sponsor', exact: true });
  if (!await link.isVisible()) failures.push('Missing Become a sponsor link on #sponsor');
  else {
    const destination = new URL(await link.getAttribute('href'), page.url());
    assert.equal(destination.protocol, 'https:');
    assert.notEqual(destination.hostname, 'localhost');
  }
  const refresh = main.getByRole('button', { name: 'Refresh contributions', exact: true });
  assert.equal(await refresh.isVisible(), true, 'Refresh stays in the Sponsor Portal header');
  assert.equal(await page.locator('.sponsor-panel-head').getByRole('button', { name: 'Refresh contributions', exact: true }).count(), 1, 'Refresh is compacted into the header row');
  const countryTabs = await page.evaluate(() => {
    const tabs = document.querySelector('.sponsor-country-tabs');
    const kenya = [...(tabs?.querySelectorAll('button') ?? [])].find(button => button.textContent?.includes('Kenya'));
    if (!tabs || !kenya) return null;
    const before = tabs.getBoundingClientRect();
    kenya.scrollIntoView({ inline: 'center', block: 'nearest' });
    const after = kenya.getBoundingClientRect();
    const tabsAfter = tabs.getBoundingClientRect();
    const style = getComputedStyle(tabs);
    return {
      scrollable: tabs.scrollWidth > tabs.clientWidth && ['auto', 'scroll'].includes(style.overflowX),
      scrolled: tabs.scrollLeft > 0,
      kenyaVisible: after.width > 0 && after.left >= tabsAfter.left - 1 && after.right <= tabsAfter.right + 1,
      fits: !kenya || before.width > 0,
    };
  });
  assert.ok(countryTabs && countryTabs.scrollable && countryTabs.scrolled && countryTabs.kenyaVisible, `Sponsor country tabs must scroll horizontally so Kenya · Coming soon is reachable and not clipped: ${JSON.stringify(countryTabs)}`);
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
