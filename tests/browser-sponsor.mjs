import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setupAuth, navigateTo } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'sponsor@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  const admin = { id: '10000000-0000-4000-8000-000000000002', email: 'sponsor-admin@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [{ id: '20000000-0000-4000-8000-000000000001', factor_type: 'totp', status: 'verified' }] };
  const date = new Date().toISOString();
  const photoId = '70000000-0000-4000-8000-000000000031';
  const requestId = '71000000-0000-4000-8000-000000000031';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
  const pngUrl = `data:image/png;base64,${png.toString('base64')}`;
  const showcase = [
    { id: '81000000-0000-4000-8000-000000000001', sponsor_name: 'Lagos Education Trust', item_title: 'Mathematics textbooks', quantity: '40 packs', institution_name: 'Ikeja Senior Grammar School', state_name: 'Lagos', category: 'Books and supplies', estimated_value_kobo: 15000000, status: 'fulfilled', published_at: date, fulfilled_at: date, has_photo: true },
    { id: '81000000-0000-4000-8000-000000000002', sponsor_name: 'Northern Tech Foundation', item_title: 'Desktop computers', quantity: '6 units', institution_name: 'Kano Model Secondary School', state_name: 'Kano', category: 'Technology', estimated_value_kobo: 24000000, status: 'approved', published_at: date, fulfilled_at: null, has_photo: false },
  ];
  const institutions = [
    { id: '82000000-0000-4000-8000-000000000001', name: 'Fixture Federal College', institution_type: 'polytechnic', ownership: 'federal', state_name: 'Lagos', city: 'Ikeja' },
    { id: '82000000-0000-4000-8000-000000000002', name: 'Fixture Northern Academy', institution_type: 'university', ownership: 'state', state_name: 'Kano', city: 'Kano' },
  ];
  const calls = [];
  let failShowcase = false, submittedRequest = null, profile = null, uploads = 0, photoReads = 0, adminDecisions = 0;
  const sponsorRequestRow = () => submittedRequest ? [{
    ...submittedRequest,
    sponsor_id: user.id,
    sponsor_name: profile?.organisation_name ?? 'Fixture Sponsors',
    has_photo: Boolean(submittedRequest.photo_id),
    photo_id: undefined,
    note: undefined,
  }] : [];

  const installRoutes = async (ctx) => {
    await ctx.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname; return route.fulfill({ path: path.resolve(root, '.' + (p === '/' ? '/index.html' : p)) }); });
    await ctx.route(`${backend}/**`, async route => {
      const req = route.request(), url = new URL(req.url());
      const body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {};
      let data = { data: [] }, status = 200;
      if (url.pathname.endsWith('/device-access')) data = { verified: true };
      else if (url.pathname.endsWith('/auth/v1/user')) data = user.id === '10000000-0000-4000-8000-000000000002' ? admin : user;
      else if (url.pathname.endsWith('/public-feed')) {
        if (body.feed === 'sponsor_showcase_feed') {
          if (failShowcase) { status = 503; data = { error: 'Showcase unavailable' }; }
          else data = { data: showcase };
        }
      } else if (url.pathname.endsWith('/product-api')) {
        calls.push(body);
        switch (body.action) {
          case 'get_account_access': data = { data: { roles: ['requester', 'admin'], aal: 'aal2' } }; break;
          case 'get_operations_queue': data = { data: { reports: [], privacyRequests: [], audit: [] } }; break;
          case 'get_my_age_status': data = { data: { adultVerified: true } }; break;
          case 'get_sponsor_workspace': data = { data: { adultVerified: true, profile, requests: submittedRequest ? [submittedRequest] : [] } }; break;
          case 'save_sponsor_profile':
            assert.equal(body.organisationName, 'Fixture Sponsors');
            profile = { organisation_name: body.organisationName, created_at: date, updated_at: date };
            data = { data: profile }; break;
          case 'create_sponsor_request':
            assert.equal(body.itemTitle, 'Science kits');
            assert.equal(body.quantity, '12 boxes');
            assert.equal(body.category, 'Technology');
            assert.equal(body.estimatedValueNaira, '80000');
            assert.equal(body.stateName, 'Lagos');
            assert.equal(body.photoId, photoId);
            submittedRequest = {
              id: requestId, item_title: body.itemTitle, quantity: body.quantity,
              institution_id: body.institutionId, institution_name: 'Fixture Federal College',
              state_name: body.stateName, category: body.category, estimated_value_kobo: 8000000,
              note: body.note, photo_id: body.photoId, status: 'pending_review',
              review_reason: null, reviewed_at: null, fulfilled_at: null, published_at: null,
              created_at: date, updated_at: date,
            };
            data = { data: { id: requestId, status: 'pending_review' }, message: 'Your contribution was sent for review.' }; break;
          case 'get_sponsor_review_queue': data = { data: { requests: sponsorRequestRow() } }; break;
          case 'review_sponsor_request':
            assert.equal(body.id, requestId);
            assert.equal(body.decision, 'approve');
            assert.equal(body.reason, 'Catalogue and value checked');
            adminDecisions++;
            submittedRequest = { ...submittedRequest, status: 'approved', review_reason: body.reason, reviewed_at: date, published_at: date };
            data = { data: { id: requestId, status: 'approved' } }; break;
          default: data = { data: {} };
        }
      } else if (url.pathname.endsWith('/messaging-api')) {
        calls.push(body);
        if (body.action === 'reserve_media') {
          assert.equal(body.purpose, 'sponsor');
          data = { data: { id: photoId, path: `${user.id}/${photoId}`, token: 'signed-upload-fixture' } };
        } else if (body.action === 'complete_media') {
          assert.equal(body.id, photoId);
          data = { data: { saved: true } };
        } else if (body.action === 'read_sponsor_media') {
          photoReads++;
          data = { data: { url: pngUrl } };
        } else data = { data: {} };
      } else if (url.pathname.includes('/storage/v1/')) {
        uploads++;
        data = { Key: `app-photos/${user.id}/${photoId}`, Id: photoId };
      } else if (url.pathname.includes('/rest/v1/institutions')) data = institutions;
      else if (url.pathname.includes('/rest/v1/')) data = [];
      await route.fulfill({ status, json: data });
    });
  };
  await installRoutes(context);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://localhost/#account');
  await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Browse first', exact: true }).click();
  await navigateTo(page, 'sponsor');
  await page.getByRole('heading', { name: 'Sponsor Portal', exact: true }).waitFor();
  assert.equal(await page.getByRole('tab', { name: 'Nigeria', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByRole('tab', { name: 'Ghana · Coming soon', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('tab', { name: 'Kenya · Coming soon', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('tab', { name: 'South Africa · Coming soon', exact: true }).isDisabled(), true);
  await page.getByText('Lagos Education Trust', { exact: true }).waitFor();
  await page.getByText('Mathematics textbooks · 40 packs', { exact: true }).waitFor();
  await page.getByText('Ikeja Senior Grammar School · Lagos', { exact: true }).waitFor();
  assert.equal(await page.locator('.sponsor-value').first().textContent(), '₦150,000.00');
  await page.getByText('Verified & fulfilled', { exact: true }).waitFor();
  await page.getByText('Northern Tech Foundation', { exact: true }).waitFor();
  const firstImage = page.locator('.sponsor-showcase-card img').first();
  assert.ok((await firstImage.getAttribute('alt')).includes('classroom'), 'showcase uses Nigerian school imagery with descriptive alt text');
  await firstImage.evaluate(element => element.dispatchEvent(new Event('error')));
  const firstFallback = page.locator('.sponsor-showcase-card').first().locator('.sponsor-cover[role="img"]');
  await firstFallback.waitFor();
  assert.ok((await firstFallback.getAttribute('aria-label'))?.includes('Contribution'), 'broken imagery falls back to an illustrated badge and descriptive label');

  await page.getByLabel('Search by school or sponsor', { exact: true }).fill('Ikeja');
  await page.getByText('Showing 1 of 2 contributions', { exact: true }).waitFor();
  await page.locator('select[aria-label="Filter contributions by state"]').selectOption('Kano');
  await page.getByText('No contributions match these filters', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click();
  await page.getByText('Showing 2 of 2 contributions', { exact: true }).waitFor();
  await page.locator('select[aria-label="Filter contributions by category"]').selectOption('Technology');
  await page.getByText('Showing 1 of 2 contributions', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click();

  failShowcase = true;
  await page.getByRole('button', { name: 'Refresh contributions', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: "Couldn't load contributions. Try again." }).waitFor();
  assert.equal(await page.getByText('No contributions yet.', { exact: true }).count(), 0, 'a failed feed must not be shown as an empty showcase');
  assert.equal(await page.getByText(/Showing \d+ of \d+ contributions/).count(), 0, 'a failed feed must not show a misleading result count');
  failShowcase = false;
  await page.getByRole('button', { name: 'Reload contributions', exact: true }).click();
  await page.getByText('Lagos Education Trust', { exact: true }).waitFor();

  await setupAuth(page, 'user');
  await page.getByRole('heading', { name: 'Your sponsor space', exact: true }).waitFor();
  await page.getByLabel('Organisation or sponsor name', { exact: true }).fill('Fixture Sponsors');
  await page.getByRole('button', { name: 'Save sponsor profile', exact: true }).click();
  await page.getByText('Sponsor profile saved for Fixture Sponsors.', { exact: true }).waitFor();
  await page.locator('select[name="institutionId"]').waitFor();
  await page.locator('select[name="institutionId"]').selectOption('82000000-0000-4000-8000-000000000001');
  assert.equal(await page.locator('select[name="stateName"]').inputValue(), 'Lagos');
  await page.getByLabel('Item', { exact: true }).fill('Science kits');
  await page.getByLabel('Quantity', { exact: true }).fill('12 boxes');
  await page.locator('select[name="category"]').selectOption('Technology');
  await page.getByLabel('Estimated value in naira', { exact: true }).fill('80000');
  await page.getByLabel('Private note for reviewers (optional)', { exact: true }).fill('Leave at the admin office');
  await page.locator('input[name="photo"]').setInputFiles({ name: 'science-kits.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Send for review', exact: true }).click();
  await page.getByText('Your contribution was sent for review.', { exact: true }).waitFor();
  assert.equal(uploads, 1, 'sponsor photo must be uploaded through the signed private URL');
  assert.ok(calls.some(call => call.action === 'reserve_media' && call.purpose === 'sponsor'));
  assert.ok(calls.some(call => call.action === 'complete_media'));
  assert.ok(calls.some(call => call.action === 'create_sponsor_request' && call.photoId === photoId));
  await page.getByText('Science kits · 12 boxes', { exact: true }).waitFor();
  await page.getByText('Waiting for review', { exact: true }).waitFor();
  await page.locator('.sponsor-request-row').getByRole('button', { name: 'View photo', exact: true }).click();
  await page.getByRole('img', { name: 'Shared photo', exact: true }).waitFor();
  assert.ok(photoReads >= 1);
  await page.getByRole('button', { name: 'Hide photo', exact: true }).click();

  // Web-only administrator review.
  const adminSession = {
    access_token: ['e30', Buffer.from(JSON.stringify({ sub: admin.id, role: 'authenticated', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000002' })).toString('base64url'), 'fixture'].join('.'),
    refresh_token: 'fixture-admin-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: admin,
  };
  const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await adminContext.addInitScript(({ session, key }) => { localStorage.setItem('signal:introduction:v1', 'done'); localStorage.setItem(key, JSON.stringify(session)); }, { session: adminSession, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });
  await installRoutes(adminContext);
  const adminPage = await adminContext.newPage();
  adminPage.on('pageerror', error => errors.push(error.message));
  await adminPage.goto('https://localhost/#account');
  await adminPage.locator('#boot-splash').waitFor({ state: 'detached' });
  await adminPage.locator('.settings-row').filter({ hasText: /Staff tools/ }).click();
  await adminPage.getByRole('heading', { name: 'Sponsor contribution review', exact: true }).waitFor();
  await adminPage.getByText('Science kits · 12 boxes', { exact: true }).waitFor();
  await adminPage.locator('.sponsor-request-row').getByRole('button', { name: 'View photo', exact: true }).click();
  await adminPage.getByRole('img', { name: 'Shared photo', exact: true }).waitFor();
  await adminPage.getByRole('button', { name: 'Hide photo', exact: true }).click();
  await adminPage.getByRole('textbox', { name: 'Review reason', exact: true }).fill('Catalogue and value checked');
  await adminPage.getByRole('button', { name: 'Save sponsor decision', exact: true }).click();
  await adminPage.getByText('Sponsor review decision recorded.', { exact: true }).waitFor();
  assert.equal(adminDecisions, 1);

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Overflow at ${width}px`);
  }
  assert.deepEqual(errors, []);
  await adminContext.close();
  console.log('Sponsor Portal browser checks passed: public showcase, Nigerian imagery fallback, filters, loading/error/empty states, verified sponsor profile, private photo upload and request statuses, and web-only MFA administrator review. All backend responses are fixtures; no real contribution or review was created.');
} finally { await browser.close(); }
