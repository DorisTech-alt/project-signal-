import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setupAuth, navigateTo } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const date = new Date().toISOString();
  const reportersGroupId = '93000000-0000-4000-8000-000000000001';
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'reporter@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  const admin = { id: '10000000-0000-4000-8000-000000000002', email: 'editor@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [{ id: '20000000-0000-4000-8000-000000000001', factor_type: 'totp', status: 'verified' }] };
  let accountType = 'regular', reporterStatus = 'not_applied', applications = 0, decisions = 0, submittedNews = null, joinedGroup = null;
  const calls = [];
  const newsArticles = [
    { id: '94000000-0000-4000-8000-000000000001', title: 'Community market hours', body: 'The local market has published updated opening hours for the coming month.', category_key: 'Community', audience: 'regular', status: 'published', published_at: date, updated_at: date, retraction_note: null, has_photo: false },
    { id: '94000000-0000-4000-8000-000000000002', title: 'Campus study spaces', body: 'Student groups have opened additional study spaces on campus this term.', category_key: 'Education', audience: 'student', status: 'published', published_at: date, updated_at: date, retraction_note: null, has_photo: false },
  ];
  const groups = [
    { id: reportersGroupId, slug: 'news-reporters', name: 'News Reporters', description: 'For approved reporters.', rules: 'Be accurate.', category_key: 'News', access_type: 'news_reporter_verified', created_at: date },
    { id: '93000000-0000-4000-8000-000000000002', slug: 'signal-service-community', name: 'General Service Community', description: 'Open group.', rules: 'Be respectful.', category_key: 'General services', access_type: 'open', created_at: date },
  ];

  const installRoutes = async (ctx, directory = root) => {
    await ctx.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname; return route.fulfill({ path: path.resolve(directory, '.' + (p === '/' ? '/index.html' : p)) }); });
    await ctx.route(`${backend}/**`, async route => {
      const req = route.request(), url = new URL(req.url());
      const body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {};
      let data = { data: [] };
      if (url.pathname.endsWith('/device-access')) data = { verified: true };
      else if (url.pathname.endsWith('/auth/v1/user')) data = user.id === admin.id ? admin : user;
      else if (url.pathname.endsWith('/public-feed')) {
        if (body.feed === 'news_feed') data = { data: newsArticles.filter(item => accountType === 'student' || item.audience !== 'student') };
        if (body.feed === 'community_directory') data = { data: groups };
      } else if (url.pathname.endsWith('/product-api')) {
        calls.push(body);
        switch (body.action) {
          case 'get_account_access': data = { data: { roles: ['admin'], aal: 'aal2' } }; break;
          case 'get_operations_queue': data = { data: { reports: [], privacyRequests: [], audit: [] } }; break;
          case 'get_my_age_status': data = { data: { adultVerified: true } }; break;
          case 'get_news_reporter_status': data = { data: { accountType, status: reporterStatus, reviewReason: null, reviewedAt: null } }; break;
          case 'apply_news_reporter':
            assert.equal(body.note, 'Local education and market stories');
            applications++;
            reporterStatus = 'pending_review';
            data = { data: { status: 'pending_review' }, message: 'Your reporter application was sent for review.' }; break;
          case 'get_news_reporter_queue': data = { data: { requests: reporterStatus === 'pending_review' ? [{ user_id: user.id, display_name: 'Fixture reporter', account_type: accountType, status: 'pending_review', note: 'Local education and market stories', review_reason: null, created_at: date }] : [] } }; break;
          case 'review_news_reporter':
            assert.equal(body.userId, user.id);
            assert.equal(body.decision, 'approve');
            assert.equal(body.reason, 'Editorial checks completed');
            decisions++;
            reporterStatus = 'approved';
            data = { data: { user_id: user.id, status: 'approved' } }; break;
          case 'submit_news':
            assert.equal(body.audience, 'student');
            submittedNews = body;
            data = { data: { id: '95000000-0000-4000-8000-000000000001', status: 'submitted' }, message: 'Your story is private until an editor reviews it.' }; break;
          case 'join_community':
            assert.equal(body.communityId, reportersGroupId, 'only approved reporters can join the Reporters group');
            joinedGroup = body.communityId;
            data = { data: { status: 'active' } }; break;
          case 'get_my_community_occupation_access': data = { data: { eligible: false, occupation: null, category: null, requests: [] } }; break;
          case 'get_product_review_queue': data = { data: { roles: ['admin'] } }; break;
          default: data = { data: {} };
        }
      } else if (url.pathname.includes('/rest/v1/')) data = [];
      await route.fulfill({ json: data });
    });
  };

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await installRoutes(context);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://localhost/#account');
  await setupAuth(page, 'user');
  await page.locator('#boot-splash').waitFor({ state: 'detached' });
  await navigateTo(page, 'news');
  await page.getByRole('heading', { name: 'Reviewed news', exact: true }).waitFor();
  await page.getByText('Community market hours', { exact: true }).waitFor();
  assert.equal(await page.getByText('Campus study spaces', { exact: true }).count(), 0, 'regular users see only Regular news');
  assert.equal(await page.getByRole('button', { name: 'Apply to become a reporter', exact: true }).isVisible(), true);
  assert.equal(await page.getByRole('button', { name: 'Send to editors', exact: true }).count(), 0, 'non-reporters cannot see story submission tools');
  await page.getByLabel('Why do you want to report? (optional)', { exact: true }).fill('Local education and market stories');
  await page.getByRole('button', { name: 'Apply to become a reporter', exact: true }).click();
  await page.getByText('Your reporter application is waiting for review.', { exact: true }).waitFor();
  assert.equal(applications, 1);
  assert.equal(await page.getByRole('button', { name: 'Send to editors', exact: true }).count(), 0, 'pending applicants remain read-only');

  // Web-only administrator/editor review.
  const adminSession = {
    access_token: ['e30', Buffer.from(JSON.stringify({ sub: admin.id, role: 'authenticated', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000002' })).toString('base64url'), 'fixture'].join('.'),
    refresh_token: 'fixture-editor-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: admin,
  };
  const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  await adminContext.addInitScript(({ session, key }) => { localStorage.setItem('signal:introduction:v1', 'done'); localStorage.setItem(key, JSON.stringify(session)); }, { session: adminSession, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });
  await installRoutes(adminContext, fileURLToPath(new URL('../web/admin/dist/', import.meta.url)));
  const adminPage = await adminContext.newPage();
  adminPage.on('pageerror', error => errors.push(error.message));
  await adminPage.goto('https://localhost/#account');
  await adminPage.locator('#boot-splash').waitFor({ state: 'detached' });
  await adminPage.getByRole('button').filter({ hasText: /Staff tools/ }).click();
  await adminPage.getByRole('heading', { name: 'News reporter applications', exact: true }).waitFor();
  await adminPage.getByText('Fixture reporter', { exact: true }).waitFor();
  await adminPage.getByRole('textbox', { name: 'Review reason', exact: true }).fill('Editorial checks completed');
  await adminPage.getByRole('button', { name: 'Save reporter decision', exact: true }).click();
  await adminPage.getByText('Reporter decision recorded.', { exact: true }).waitFor();
  assert.equal(decisions, 1);

  // Approved student reporter sees Student + Regular news and can submit with an audience.
  accountType = 'student';
  await navigateTo(page, 'home');
  await navigateTo(page, 'news');
  await page.getByText('Campus study spaces', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Send a story for review', exact: true }).waitFor();
  await page.locator('select[name="audience"]').selectOption('student');
  await page.getByLabel('Headline', { exact: true }).fill('Student reporter update');
  await page.locator('select[name="category"]').selectOption('Education');
  await page.getByLabel('Story', { exact: true }).fill('A reviewed campus story submitted by an approved student reporter.');
  await page.getByRole('button', { name: 'Send to editors', exact: true }).click();
  await page.getByText('Your story is private until an editor reviews it.', { exact: true }).waitFor();
  assert.equal(submittedNews?.audience, 'student');

  await navigateTo(page, 'communities');
  await page.getByRole('heading', { name: 'News Reporters', exact: true }).waitFor();
  await page.getByText('Approved reporters', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Join Reporters group', exact: true }).click();
  await page.getByRole('heading', { name: 'News Reporters', exact: true }).waitFor();
  assert.equal(joinedGroup, reportersGroupId);

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Overflow at ${width}px`);
  }
  assert.ok(calls.some(call => call.action === 'get_news_reporter_status'));
  assert.deepEqual(errors, []);
  await adminContext.close();
  console.log('News Reporter browser checks passed: free regular/student news audiences, reporter apply/pending/approved states, web-only MFA editorial approval, student reporter story submission and Reporters group membership. All backend responses are fixtures.');
} finally { await browser.close(); }
