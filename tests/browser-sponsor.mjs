import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setupAuth } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../web/sponsor/dist/', import.meta.url));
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
  const approvedInstitutionId = '82000000-0000-4000-8000-000000000001';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
  const pngUrl = `data:image/png;base64,${png.toString('base64')}`;
  const showcase = [
    { id: '81000000-0000-4000-8000-000000000001', sponsor_name: 'Lagos Education Trust', benefactor_type: 'Company', item_title: 'Mathematics textbooks', quantity: '40 packs', institution_name: 'Ikeja Senior Grammar School', state_name: 'Lagos', category: 'Books and supplies', support_type: 'Textbooks', target_country: 'Nigeria', currency: 'NGN', estimated_value_kobo: 15000000, status: 'fulfilled', published_at: date, fulfilled_at: date, has_photo: true },
    { id: '81000000-0000-4000-8000-000000000002', sponsor_name: 'Northern Tech Foundation', benefactor_type: 'Individual', item_title: 'Desktop computers', quantity: '6 units', institution_name: 'Kano Model Secondary School', state_name: 'Kano', category: 'Technology', support_type: 'Equipment', target_country: 'Nigeria', currency: 'USD', estimated_value_kobo: 24000000, status: 'approved', published_at: date, fulfilled_at: null, has_photo: false },
  ];
  const institutions = [
    { id: approvedInstitutionId, name: 'Fixture Federal College', institution_type: 'polytechnic', ownership: 'federal', state_name: 'Lagos', city: 'Ikeja' },
    { id: '82000000-0000-4000-8000-000000000002', name: 'Fixture Northern Academy', institution_type: 'university', ownership: 'state', state_name: 'Kano', city: 'Kano' },
  ];
  const calls = [];
  let failShowcase = false, emptyShowcase = false, failWorkspace = false, failProfileSave = true;
  let workspaceGate = null, profileGate = null, submitGate = null;
  let submittedRequest = null, profile = null, uploads = 0, photoReads = 0, reviewPhotoReads = 0, adminDecisions = 0;
  const sponsorRequestRow = () => submittedRequest ? [{
    ...submittedRequest,
    sponsor_id: user.id,
    sponsor_name: profile?.organisation_name ?? 'Fixture Sponsors',
    has_photo: Boolean(submittedRequest.photo_id),
    photo_id: undefined,
    note: undefined,
  }] : [];

  const installRoutes = async (ctx, directory = root) => {
    await ctx.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname; return route.fulfill({ path: path.resolve(directory, '.' + (p === '/' ? '/index.html' : p)) }); });
    await ctx.route(`${backend}/**`, async route => {
      const req = route.request(), url = new URL(req.url());
      const body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {};
      let data = { data: [] }, status = 200;
      if (url.pathname.endsWith('/device-access')) data = { verified: true };
      else if (url.pathname.endsWith('/auth/v1/user')) data = user;
      else if (url.pathname.endsWith('/public-feed')) {
        if (body.feed === 'sponsor_showcase_feed') {
          if (failShowcase) { status = 503; data = { error: 'Showcase unavailable' }; }
          else if (emptyShowcase) data = { data: [] };
          else data = { data: showcase };
        }
      } else if (url.pathname.endsWith('/product-api')) {
        calls.push(body);
        switch (body.action) {
          case 'get_account_access': data = { data: { roles: ['requester', 'admin'], aal: 'aal2' } }; break;
          case 'get_operations_queue': data = { data: { reports: [], privacyRequests: [], audit: [] } }; break;
          case 'get_my_age_status': data = { data: { adultVerified: true } }; break;
          case 'get_sponsor_workspace':
            if (workspaceGate) await workspaceGate;
            if (failWorkspace) { status = 503; data = { error: 'Workspace unavailable' }; break; }
            data = { data: { adultVerified: true, profile, requests: submittedRequest ? [submittedRequest] : [] } }; break;
          case 'save_sponsor_profile':
            if (profileGate) await profileGate;
            assert.equal(body.organisationName, 'Fixture Sponsors');
            assert.equal(body.benefactorType, 'Church');
            assert.equal(body.country, 'Nigeria');
            assert.equal(body.stateTown, 'Lagos');
            assert.equal(body.titleRole, 'Head Pastor');
            if (failProfileSave) {
              failProfileSave = false;
              status = 409;
              data = { error: 'Your sponsor profile could not be saved. Check your details and try again.' };
              break;
            }
            profile = { organisation_name: body.organisationName, benefactor_type: body.benefactorType, title_role: body.titleRole, country: body.country, state_town: body.stateTown, created_at: date, updated_at: date };
            data = { data: profile }; break;
          case 'create_sponsor_request':
            if (submitGate) await submitGate;
            assert.equal(body.itemTitle, 'Science kits');
            assert.equal(body.quantity, '12 boxes');
            assert.equal(body.supportType, 'Equipment');
            assert.equal(body.targetCountry, 'Nigeria');
            assert.equal(body.currency, 'USD');
            assert.equal(body.amount, '80000');
            assert.equal(body.institutionId, null);
            assert.equal(body.institutionName, 'Community Secondary School');
            assert.equal(body.stateName, 'Oyo');
            assert.equal(body.note, 'Leave at the admin office');
            assert.equal(body.photoId, photoId);
            submittedRequest = {
              id: requestId, item_title: body.itemTitle, quantity: body.quantity,
              institution_id: body.institutionId, institution_name: body.institutionName,
              state_name: body.stateName, category: 'Technology', support_type: body.supportType,
              target_country: body.targetCountry, currency: body.currency, estimated_value_kobo: 8000000,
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
          if (body.review) reviewPhotoReads++;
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
  const formatMoney = (value, currency) => page.evaluate(({ value, currency }) => new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value), { value, currency });
  await page.goto('https://localhost/#account');
  await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Browse first', exact: true }).click();
  assert.equal(await page.getByRole('button',{ name:'Sign in or create an account' }).count(),1);
  await page.getByRole('heading', { name: 'Sponsor Portal', exact: true }).waitFor();

  // Public showcase: tabbed layout, country availability, classification badges, imagery fallback and filters.
  assert.equal(await page.getByRole('tab', { name: 'Showcase', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByRole('tab', { name: 'My Sponsor Space', exact: true }).getAttribute('aria-selected'), 'false');
  assert.equal(await page.getByRole('tab', { name: 'Nigeria', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByRole('tab', { name: 'Ghana · Coming soon', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('tab', { name: 'Kenya · Coming soon', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('tab', { name: 'South Africa · Coming soon', exact: true }).isDisabled(), true);
  await page.getByText('Lagos Education Trust', { exact: true }).waitFor();
  const firstCard = page.locator('.sponsor-showcase-card').filter({ hasText: 'Lagos Education Trust' });
  await firstCard.getByText('Company', { exact: true }).waitFor();
  await firstCard.getByText('Mathematics textbooks · 40 packs', { exact: true }).waitFor();
  await firstCard.getByText('Ikeja Senior Grammar School · Lagos', { exact: true }).waitFor();
  await firstCard.getByText('Textbooks', { exact: true }).waitFor();
  await firstCard.getByText('Verified & fulfilled', { exact: true }).waitFor();
  assert.equal((await firstCard.locator('.sponsor-value').textContent()).trim(), '₦150,000.00');
  const expectedShowcaseUsd = await formatMoney(240000, 'USD');
  const secondCard = page.locator('.sponsor-showcase-card').filter({ hasText: 'Northern Tech Foundation' });
  await secondCard.getByText('Individual', { exact: true }).waitFor();
  await secondCard.getByText('Desktop computers · 6 units', { exact: true }).waitFor();
  await secondCard.getByText('Equipment', { exact: true }).waitFor();
  await secondCard.getByText('Verified', { exact: true }).waitFor();
  assert.equal((await secondCard.locator('.sponsor-value').textContent()).trim(), expectedShowcaseUsd);
  const firstImage = firstCard.locator('.sponsor-cover img');
  assert.ok((await firstImage.getAttribute('alt')).includes('Contribution to'), 'showcase imagery uses descriptive alt text');
  await firstImage.evaluate(element => element.dispatchEvent(new Event('error')));
  const firstFallback = firstCard.locator('.sponsor-cover[role="img"]');
  await firstFallback.waitFor();
  assert.ok((await firstFallback.getAttribute('aria-label'))?.includes('Contribution to'), 'broken imagery falls back to an illustrated badge and descriptive label');

  await page.getByLabel('Search by school or sponsor', { exact: true }).fill('Ikeja');
  await page.getByText('Showing 1 of 2 contributions', { exact: true }).waitFor();
  await page.locator('select[aria-label="Filter contributions by state"]').selectOption('Kano');
  await page.getByText('No contributions match these filters', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click();
  await page.getByText('Showing 2 of 2 contributions', { exact: true }).waitFor();
  await page.locator('select[aria-label="Filter contributions by category"]').selectOption('Equipment');
  await page.getByText('Showing 1 of 2 contributions', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click();

  emptyShowcase = true;
  await page.getByRole('button', { name: 'Refresh contributions', exact: true }).click();
  await page.getByText('No contributions yet.', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Showing \d+ of \d+ contributions/).count(), 0, 'empty showcase must not show a result count');
  emptyShowcase = false;
  await page.getByRole('button', { name: 'Refresh contributions', exact: true }).click();
  await page.getByText('Lagos Education Trust', { exact: true }).waitFor();

  failShowcase = true;
  await page.getByRole('button', { name: 'Refresh contributions', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: "Couldn't load contributions. Try again." }).waitFor();
  assert.equal(await page.getByText('No contributions yet.', { exact: true }).count(), 0, 'a failed feed must not be shown as an empty showcase');
  assert.equal(await page.getByText(/Showing \d+ of \d+ contributions/).count(), 0, 'a failed feed must not show a misleading result count');
  failShowcase = false;
  await page.getByRole('button', { name: 'Reload contributions', exact: true }).click();
  await page.getByText('Lagos Education Trust', { exact: true }).waitFor();

  await page.getByRole('tab', { name: 'My Sponsor Space', exact: true }).click();
  await page.getByRole('heading', { name: 'Sign in to sponsor a contribution', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();

  // Signed-in sponsor space: loading/error recovery, onboarding, saving and contribution submission.
  failWorkspace = true;
  await setupAuth(page, 'user', 'sponsor');
  await page.getByRole('heading', { name: 'Sponsor Portal', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'My Sponsor Space', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: "Couldn't load your sponsor space. Try again." }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Reload sponsor space', exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Retry workspace', exact: true }).count(), 0);
  assert.equal(await page.getByText('Workspace unavailable', { exact: true }).count(), 0, 'workspace errors must use plain human copy');
  failWorkspace = false;
  let releaseWorkspace;
  workspaceGate = new Promise(resolve => { releaseWorkspace = resolve; });
  await page.getByRole('button', { name: 'Reload sponsor space', exact: true }).click();
  await page.getByText('Loading your sponsor profile and requests…', { exact: true }).waitFor();
  releaseWorkspace();
  workspaceGate = null;
  await page.getByRole('heading', { name: 'Set up your sponsor profile', exact: true }).waitFor();
  assert.deepEqual(await page.locator('#sponsor-benefactor-type').locator('option').allTextContents(), ['Company', 'Church', 'Mosque', 'Traditional Ruler (Oba/Palace)', 'Community Group', 'Individual', 'International']);
  await page.locator('#sponsor-benefactor-type').selectOption('Church');
  await page.locator('#sponsor-organisation').fill('Fixture Sponsors');
  await page.locator('#sponsor-profile-country').selectOption('Nigeria');
  await page.locator('#sponsor-title-role').fill('Head Pastor');
  await page.locator('#sponsor-state-town').fill('Lagos');
  let releaseProfile;
  profileGate = new Promise(resolve => { releaseProfile = resolve; });
  await page.getByRole('button', { name: 'Save sponsor profile', exact: true }).click();
  await page.getByRole('button', { name: 'Saving…', exact: true }).waitFor();
  releaseProfile();
  profileGate = null;
  await page.getByRole('alert').filter({ hasText: 'Your sponsor profile could not be saved. Check your details and try again.' }).waitFor();
  await page.getByRole('button', { name: 'Save sponsor profile', exact: true }).click();
  await page.getByRole('heading', { name: 'Fixture Sponsors', exact: true }).waitFor();
  await page.getByText('Church · Head Pastor', { exact: true }).waitFor();
  await page.getByText('Lagos, Nigeria', { exact: true }).waitFor();
  await page.getByText('Sponsor profile saved for Fixture Sponsors.', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'My submissions', exact: true }).waitFor();
  await page.getByText('No contributions submitted yet', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Submit a contribution', exact: true }).waitFor();
  assert.deepEqual(await page.locator('#sponsor-support-type').locator('option').allTextContents(), ['Textbooks', 'Scholarship', 'Fees', 'Equipment', 'Community program']);
  await page.locator('#sponsor-support-type').selectOption('Equipment');
  assert.equal(await page.locator('#sponsor-target-country').inputValue(), 'Nigeria');
  assert.equal(await page.locator('#sponsor-target-country').locator('option[value="Ghana"]').evaluate(option => option.disabled), true);
  await page.locator('#sponsor-institution-search').fill('Northern');
  await page.locator('#sponsor-institution').selectOption('82000000-0000-4000-8000-000000000002');
  await page.locator('#sponsor-institution-search').fill('');
  await page.locator('#sponsor-institution').selectOption(approvedInstitutionId);
  assert.equal(await page.locator('#sponsor-state').inputValue(), 'Lagos');
  assert.equal(await page.locator('#sponsor-state').isDisabled(), true);
  await page.getByRole('button', { name: 'Enter manually', exact: true }).click();
  await page.locator('#sponsor-manual-institution').fill('Community Secondary School');
  await page.locator('#sponsor-state').selectOption('Oyo');
  await page.locator('#sponsor-item').fill('Science kits');
  await page.locator('#sponsor-quantity').fill('12 boxes');
  await page.locator('#sponsor-currency').selectOption('USD');
  await page.locator('#sponsor-amount').fill('80000');
  await page.locator('#sponsor-note').fill('Leave at the admin office');
  await page.locator('input[name="photo"]').setInputFiles({ name: 'science-kits.png', mimeType: 'image/png', buffer: png });
  let releaseSubmit;
  submitGate = new Promise(resolve => { releaseSubmit = resolve; });
  await page.getByRole('button', { name: 'Send for review', exact: true }).click();
  await page.getByRole('button', { name: 'Sending for review…', exact: true }).waitFor();
  releaseSubmit();
  submitGate = null;
  await page.getByText('Your contribution was sent for review.', { exact: true }).waitFor();
  assert.equal(uploads, 1, 'sponsor photo must be uploaded through the signed private URL');
  assert.ok(calls.some(call => call.action === 'reserve_media' && call.purpose === 'sponsor'));
  assert.ok(calls.some(call => call.action === 'complete_media'));
  assert.ok(calls.some(call => call.action === 'create_sponsor_request' && call.photoId === photoId && call.supportType === 'Equipment' && call.targetCountry === 'Nigeria' && call.currency === 'USD'));
  const requestRow = page.locator('.sponsor-request-row').filter({ hasText: 'Science kits · 12 boxes' });
  await requestRow.waitFor();
  await requestRow.getByText('Community Secondary School · Oyo', { exact: true }).waitFor();
  await requestRow.getByText('Pending review', { exact: true }).waitFor();
  await requestRow.getByText('Equipment', { exact: true }).waitFor();
  assert.equal((await requestRow.locator('.sponsor-request-amount').textContent()).trim(), await formatMoney(80000, 'USD'));
  await requestRow.getByRole('button', { name: 'View photo', exact: true }).click();
  await requestRow.getByRole('img', { name: 'Shared photo', exact: true }).waitFor();
  assert.ok(photoReads >= 1);
  await requestRow.getByRole('button', { name: 'Hide photo', exact: true }).click();

  // Web-only administrator review with expanded classification and private photo access.
  const adminSession = {
    access_token: ['e30', Buffer.from(JSON.stringify({ sub: admin.id, role: 'authenticated', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000002' })).toString('base64url'), 'fixture'].join('.'),
    refresh_token: 'fixture-admin-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: admin,
  };
  const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await adminContext.addInitScript(({ session, key }) => { localStorage.setItem('signal:introduction:v1', 'done'); localStorage.setItem(key, JSON.stringify(session)); }, { session: adminSession, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });
  await installRoutes(adminContext, fileURLToPath(new URL('../web/admin/dist/', import.meta.url)));
  const adminPage = await adminContext.newPage();
  adminPage.on('pageerror', error => errors.push(error.message));
  await adminPage.goto('https://localhost/#account');
  await adminPage.locator('#boot-splash').waitFor({ state: 'detached' });
  await adminPage.getByRole('button').filter({ hasText: /Staff tools/ }).click();
  await adminPage.getByRole('heading', { name: 'Sponsor contribution review', exact: true }).waitFor();
  await adminPage.getByText('Science kits · 12 boxes', { exact: true }).waitFor();
  await adminPage.getByText(/Equipment · Nigeria/).waitFor();
  const adminRow = adminPage.locator('.sponsor-request-row').filter({ hasText: 'Science kits · 12 boxes' });
  await adminRow.getByRole('button', { name: 'View photo', exact: true }).click();
  await adminRow.getByRole('img', { name: 'Shared photo', exact: true }).waitFor();
  assert.ok(reviewPhotoReads >= 1);
  await adminRow.getByRole('button', { name: 'Hide photo', exact: true }).click();
  await adminRow.getByRole('textbox', { name: 'Review reason', exact: true }).fill('Catalogue and value checked');
  await adminRow.getByRole('button', { name: 'Save sponsor decision', exact: true }).click();
  await adminPage.getByText('Sponsor review decision recorded.', { exact: true }).waitFor();
  assert.equal(adminDecisions, 1);

  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await requestRow.getByText('Approved', { exact: true }).waitFor();

  const shellText = await page.locator('.sponsor-shell').innerText();
  for (const retired of ['Retry workspace', 'That action is not available', 'Choose a photo destination.', 'Showing 0 of 0 contributions', 'No published contributions yet', 'Retry contributions']) {
    assert.equal(shellText.includes(retired), false, `Retired copy must not appear in the sponsor UI: ${retired}`);
  }

  // Responsive overflow checks across both tabs from compact phones to desktop.
  for (const width of [320, 360, 390, 412, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tabName of ['Showcase', 'My Sponsor Space']) {
      await page.getByRole('tab', { name: tabName, exact: true }).click();
      await page.locator(tabName === 'Showcase' ? '#sponsor-panel-showcase' : '#sponsor-panel-workspace').waitFor();
      const layout = await page.evaluate(() => {
        const shell = document.querySelector('.sponsor-shell');
        const offenders = [...document.querySelectorAll('.sponsor-shell, .sponsor-panel, .sponsor-filters, .sponsor-showcase-card, .sponsor-request-row, .product-workspace-form')]
          .filter(element => element.getBoundingClientRect().right > innerWidth + 1 || element.getBoundingClientRect().left < -1)
          .map(element => element.className);
        return {
          documentFits: document.documentElement.scrollWidth <= innerWidth,
          bodyFits: document.body.scrollWidth <= innerWidth,
          shellFits: Boolean(shell) && shell.getBoundingClientRect().right <= innerWidth + 1 && shell.getBoundingClientRect().left >= -1,
          offenders,
        };
      });
      assert.ok(layout.documentFits && layout.bodyFits && layout.shellFits && layout.offenders.length === 0, `Sponsor Portal overflow at ${width}px on ${tabName}: ${JSON.stringify(layout)}`);
    }
  }
  assert.deepEqual(errors, []);
  await adminContext.close();
  console.log('Sponsor Portal browser checks passed: tabbed showcase, Nigerian imagery fallback, expanded filters and states, workspace loading/error recovery, benefactor onboarding, private photo upload, manual school entry, contributions in USD/NGN, status badges, and web-only MFA administrator review. All backend responses are fixtures; no real contribution or review was created.');
} finally { await browser.close(); }
