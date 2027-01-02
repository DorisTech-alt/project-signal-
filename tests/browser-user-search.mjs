import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { navigateTo } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5O0AAAAASUVORK5CYII=';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--single-process', '--no-zygote', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'test@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  const token = ['e30', Buffer.from(JSON.stringify({ sub: user.id, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000001' })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user };
  await context.addInitScript(({ session, key }) => {
    localStorage.setItem('signal:introduction:v1', 'done');
    localStorage.setItem(key, JSON.stringify(session));
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !window.__searchOffline });
  }, { session, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });

  const peerA = '10000000-0000-4000-8000-0000000000aa';
  const peerB = '10000000-0000-4000-8000-0000000000bb';
  const peerC = '10000000-0000-4000-8000-0000000000cc';
  const results = [
    { id: peerA, display_name: 'Ada Okafor', username: 'ada_okafor', city: 'Ikeja', state_name: 'Lagos', verified: true, student: false, early_supporter: true, has_photo: false, photo_visible: false, is_following: false, follows_you: true, photo_url: null },
    { id: peerB, display_name: 'Bola Adeyemi', username: 'bola', city: null, state_name: null, verified: false, student: true, early_supporter: false, has_photo: true, photo_visible: true, is_following: true, follows_you: false, photo_url: png },
  ];
  const adeResults = [
    { id: peerC, display_name: 'Ade Balogun', username: 'ade_balogun', city: 'Yaba', state_name: 'Lagos', verified: true, student: false, early_supporter: false, has_photo: true, photo_visible: true, is_following: false, follows_you: false, photo_url: png },
  ];
  const socialPosts = [
    { id: '71000000-0000-4000-8000-000000000099', author_id: peerC, author_name: 'Ade Balogun', author_handle: 'ade_balogun', body: 'Ade shares a practical community update from Yaba.', media_id: null, created_at: new Date().toISOString(), edited_at: null, like_count: 0, comment_count: 0, liked_by_me: false, saved_by_me: false },
  ];
  const communityDirectory = [
    { id: '50000000-0000-4000-8000-000000000099', slug: 'ade-makers', name: 'Ade Makers', description: 'A community for Ade and local makers.', rules: 'Be respectful', category_key: 'Engineering', access_type: 'open', created_at: new Date().toISOString() },
  ];
  let offline = false;
  let searchMode = 'results';
  let requestStatus = 'requested';
  const searchCalls = [];
  const productCalls = [];
  const requestCalls = [];
  const followCalls = [];

  await context.route('https://localhost/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    return route.fulfill({ path: path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname)) });
  });
  await context.route(`${backend}/**`, async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (offline) return route.abort('internetdisconnected');
    let body = {};
    try { body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {}; } catch { body = {}; }
    let data = { data: [] };
    let status = 200;
    if (url.pathname.endsWith('/device-access')) data = { verified: true };
    else if (url.pathname.endsWith('/auth/v1/token')) data = session;
    else if (url.pathname.endsWith('/auth/v1/user')) data = user;
    else if (url.pathname.endsWith('/product-api')) {
      productCalls.push(body);
      if (body.action === 'get_account_access') data = { data: { roles: ['requester'], aal: 'aal1' } };
      else if (body.action === 'get_my_age_status') data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } };
      else if (body.action === 'get_student_verification') data = { data: null };
      else if (body.action === 'get_my_blocked_users') data = { data: [] };
      else if (body.action === 'search_users') {
        searchCalls.push(body);
        if (searchMode === 'error') { status = 500; data = { error: 'Search could not be completed. Please try again.' }; }
        else if (searchMode === 'empty') data = { data: [] };
        else if (searchMode === 'ade') data = { data: adeResults };
        else data = { data: results };
      }
      else if (body.action === 'set_user_follow') { followCalls.push(body); data = { data: { following: body.following, followers_count: 42 } }; }
      else if (body.action === 'get_social_profile') data = { data: { id: body.userId, display_name: body.userId === peerC ? 'Ade Balogun' : 'Ada Okafor', created_at: new Date().toISOString(), username: body.userId === peerC ? 'ade_balogun' : 'ada_okafor', location_label: body.userId === peerC ? 'Yaba, Lagos' : 'Ikeja, Lagos', photo_url: null, early_supporter: body.userId !== peerC, followers_count: 3, following_count: 2, posts_count: 1, is_following: false, businesses: [] } };
      else data = { data: {} };
    }
    else if (url.pathname.endsWith('/kyc-api')) data = { data: [] };
    else if (url.pathname.endsWith('/public-feed')) {
      if (body.feed === 'social_post_feed' || body.feed === 'social_following_post_feed') data = { data: socialPosts };
      else if (body.feed === 'community_directory') data = { data: communityDirectory };
      else data = { data: [] };
    }
    else if (url.pathname.includes('/rest/v1/community_memberships')) data = [];
    else if (url.pathname.includes('/rest/v1/')) data = [];
    else if (url.pathname.endsWith('/messaging-api')) {
      if (body.action === 'inbox') data = { data: { threads: [], blockedPeerIds: [], syncedAt: new Date().toISOString(), delta: false } };
      else if (body.action === 'request_chat') { requestCalls.push(body); data = { data: { id: '60000000-0000-4000-8000-000000000009', requester_id: user.id, recipient_id: body.userId, status: requestStatus, updated_at: new Date().toISOString() } }; }
      else if (body.action === 'messages') data = { data: [] };
      else data = { data: { saved: true } };
    }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://localhost/#account');
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });
  await navigateTo(page, 'Messages');
  await page.getByRole('tablist', { name: 'Message sections', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Find people', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Find people', exact: true }).getAttribute('aria-selected'), 'true', 'Find people opens the member search');
  const input = page.getByPlaceholder('Search people by name or @username');
  await input.waitFor();
  assert.equal(await input.getAttribute('aria-label'), 'Search people by name or @username', 'The member search input is labelled for assistive technology');
  assert.equal(await page.getByText('Your account ID:', { exact: false }).count(), 0, 'Messages never shows a raw account-ID form');

  const searchFor = async query => {
    await input.fill('');
    await input.fill(query);
    await page.waitForTimeout(450);
  };

  // A debounced search renders privacy-safe member cards with badges and actions.
  await searchFor('ada');
  assert.equal(searchCalls.length, 1, 'typing a query triggers exactly one debounced search');
  assert.equal(searchCalls[0].query, 'ada', 'the normalized query is sent to the product API');
  const adaRow = page.locator('.user-search-row').filter({ hasText: 'Ada Okafor' });
  await adaRow.waitFor();
  assert.equal(await adaRow.locator('.user-search-username').innerText(), '@ada_okafor', 'results show the @username');
  assert.equal(await adaRow.locator('.user-search-location').innerText(), 'Ikeja, Lagos', 'public city and state are shown');
  assert.equal(await adaRow.getByLabel('Verified').count(), 1, 'the verified badge is shown');
  assert.equal(await adaRow.getByText('Early Supporter', { exact: true }).count(), 1, 'the Early Supporter badge is shown');
  const bolaRow = page.locator('.user-search-row').filter({ hasText: 'Bola Adeyemi' });
  await bolaRow.waitFor();
  assert.equal(await bolaRow.getByLabel('Student').count(), 1, 'the student badge is shown');
  assert.equal(await bolaRow.getByRole('button', { name: 'Following', exact: true }).count(), 1, 'an already-followed member shows Following');
  assert.equal(await page.locator('.user-search-row img').count(), 1, 'a photo-visible result renders an avatar image');
  assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}/i.test(await page.locator('.user-search').innerText()), false, 'search results never expose raw member IDs');

  // Message creates a private chat request and confirms it in plain language.
  await adaRow.getByRole('button', { name: 'Message', exact: true }).click();
  await page.waitForTimeout(200);
  assert.equal(requestCalls.length, 1, 'Message sends one chat request');
  assert.equal(requestCalls[0].userId, peerA, 'the chat request targets the selected member');
  await page.getByText('Chat request sent. They must accept before you can message.', { exact: true }).waitFor();

  // Follow toggles through the product API and flips the button state.
  await adaRow.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForTimeout(200);
  assert.equal(followCalls.length, 1, 'Follow calls the product API once');
  assert.equal(followCalls[0].following, true, 'Follow requests a follow');
  await adaRow.getByRole('button', { name: 'Following', exact: true }).waitFor();

  // Empty state.
  searchMode = 'empty';
  await searchFor('zzz');
  await page.getByText('No users found', { exact: true }).waitFor();

  // Error state with a retry control.
  searchMode = 'error';
  await searchFor('qqq');
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  assert.equal(await page.locator('.user-search-state p').first().innerText(), "Search could not be completed. Please try again.", 'the mapped backend error is shown without internals');

  // Cached results: a successful search is stored, then reused while offline.
  searchMode = 'results';
  await searchFor('ada');
  await page.locator('.user-search-row').filter({ hasText: 'Ada Okafor' }).waitFor();
  offline = true;
  await page.evaluate(() => { window.__searchOffline = true; window.dispatchEvent(new Event('offline')); });
  await searchFor('ada');
  await page.getByText("You're offline. Showing saved results.", { exact: true }).waitFor();
  assert.equal(await page.locator('.user-search-row').filter({ hasText: 'Ada Okafor' }).count(), 1, 'offline search falls back to the cached results');
  offline = false;
  await page.evaluate(() => { window.__searchOffline = false; window.dispatchEvent(new Event('online')); });

  // Message opens an existing accepted conversation instead of sending another request.
  requestStatus = 'accepted';
  await page.locator('.user-search-row').filter({ hasText: 'Ada Okafor' }).getByRole('button', { name: 'Message', exact: true }).click();
  await page.getByRole('heading', { name: 'Ada Okafor', exact: true }).waitFor();
  assert.equal(requestCalls.length, 2, 'Message reuses the chat request endpoint');
  assert.equal(requestCalls[1].userId, peerA, 'the accepted chat opens for the selected member');
  assert.equal(await page.getByRole('button', { name: 'Back to conversations', exact: true }).count(), 1, 'An accepted thread opens the chat with a back control');
  await page.getByRole('button', { name: 'Chat options', exact: true }).click();
  assert.equal(await page.getByRole('menuitem', { name: 'Block member', exact: true }).count(), 1, 'The private chat menu labels the block action for people');
  await page.getByRole('button', { name: 'Chat options', exact: true }).click();
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  requestStatus = 'requested';

  // View profile opens the member's public Social profile.
  await input.waitFor();
  await searchFor('ada');
  await page.locator('.user-search-row').filter({ hasText: 'Ada Okafor' }).getByRole('button', { name: 'View profile', exact: true }).click();
  await page.getByRole('button', { name: 'Back to feed', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Ada Okafor', exact: true }).count() >= 1, true, 'View profile opens the public profile');

  // Social opens a dedicated search page with back-arrow auto-focused input and filters.
  await page.getByRole('button', { name: 'Back to feed', exact: true }).click();
  await page.locator('.social-toolbar').waitFor();
  assert.equal(await page.locator('.social-shell > h2').count(), 0, 'Social never duplicates the page title');
  await page.getByRole('button', { name: 'Search Social', exact: true }).click();
  const socialSearch = page.locator('.social-search-page');
  await socialSearch.waitFor();
  const socialSearchInput = page.getByRole('searchbox', { name: 'Search Social', exact: true });
  await socialSearchInput.waitFor();
  assert.equal(await socialSearchInput.evaluate(input => input === document.activeElement), true, 'Social search input receives focus automatically');
  assert.equal(await socialSearch.getByRole('button', { name: 'Back to feed', exact: true }).count(), 1, 'Social search has a back arrow to the feed');
  assert.equal(await socialSearch.getByRole('tab', { name: 'People', exact: true }).getAttribute('aria-selected'), 'true', 'People is the default search filter');
  assert.equal(await socialSearch.getByRole('tab', { name: 'Posts', exact: true }).count(), 1);
  assert.equal(await socialSearch.getByRole('tab', { name: 'Communities', exact: true }).count(), 1);

  // People results show avatar, name, @handle, public location and Follow/Message/View actions.
  searchMode = 'ade';
  await socialSearchInput.fill('Ade');
  await page.waitForTimeout(450);
  assert.equal(searchCalls.at(-1).query, 'Ade', 'Social search sends the typed query once');
  const adeRow = socialSearch.locator('.user-search-row').filter({ hasText: 'Ade Balogun' });
  await adeRow.waitFor();
  assert.equal(await adeRow.locator('.user-search-avatar img').count(), 1, 'a Social result shows the member avatar');
  assert.equal(await adeRow.locator('.user-search-username').innerText(), '@ade_balogun');
  assert.equal(await adeRow.locator('.user-search-location').innerText(), 'Yaba, Lagos');
  for (const action of ['Follow', 'Message', 'View profile']) assert.equal(await adeRow.getByRole('button', { name: action, exact: true }).count(), 1, `Social search result exposes ${action}`);
  const socialFollowBefore = followCalls.length;
  await adeRow.getByRole('button', { name: 'Follow', exact: true }).click();
  await adeRow.getByRole('button', { name: 'Following', exact: true }).waitFor();
  assert.equal(followCalls.length, socialFollowBefore + 1, 'Follow works from Social search');
  const socialRequestBefore = requestCalls.length;
  await adeRow.getByRole('button', { name: 'Message', exact: true }).click();
  await page.getByText('Chat request sent. They must accept before you can message.', { exact: true }).waitFor();
  assert.equal(requestCalls.length, socialRequestBefore + 1, 'Message works from Social search');

  // Posts and Communities filters search their own destinations.
  await socialSearch.getByRole('tab', { name: 'Posts', exact: true }).click();
  const postResult = socialSearch.locator('.social-search-row').filter({ hasText: 'Ade shares a practical community update' });
  await postResult.waitFor();
  await postResult.getByRole('button', { name: 'View post', exact: true }).click();
  const socialSheet = page.locator('.social-sheet');
  await socialSheet.waitFor();
  assert.ok((await socialSheet.textContent()).includes('Ade shares a practical community update'), 'View post opens the post context');
  await page.keyboard.press('Escape');
  await socialSheet.waitFor({ state: 'detached' });
  await socialSearch.getByRole('tab', { name: 'Communities', exact: true }).click();
  const communityResult = socialSearch.locator('.social-search-row').filter({ hasText: 'Ade Makers' });
  await communityResult.waitFor();
  assert.equal(await communityResult.getByRole('button', { name: 'View community', exact: true }).count(), 1);

  // Empty, error and offline cached states stay inside the dedicated search page.
  searchMode = 'empty';
  await socialSearch.getByRole('tab', { name: 'People', exact: true }).click();
  await socialSearchInput.fill('');
  await socialSearchInput.fill('zzz');
  await page.getByText('No results for “zzz”', { exact: true }).waitFor();
  searchMode = 'error';
  await socialSearchInput.fill('');
  await socialSearchInput.fill('qqq');
  await socialSearch.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  searchMode = 'ade';
  await socialSearchInput.fill('');
  await socialSearchInput.fill('Ade');
  await adeRow.waitFor();
  offline = true;
  await page.evaluate(() => { window.__searchOffline = true; window.dispatchEvent(new Event('offline')); });
  await socialSearchInput.fill('');
  await socialSearchInput.fill('Ade');
  await page.getByText("You're offline. Showing saved results.", { exact: true }).waitFor();
  assert.equal(await adeRow.count(), 1, 'offline Social search falls back to cached results');
  offline = false;
  await page.evaluate(() => { window.__searchOffline = false; window.dispatchEvent(new Event('online')); });

  // Android/system Back and the on-screen back arrow both return to the feed.
  await page.evaluate(() => window.history.back());
  await page.locator('.social-toolbar').waitFor();
  assert.equal(await page.locator('.social-search-page').count(), 0, 'System Back closes Social search');
  await page.getByRole('button', { name: 'Search Social', exact: true }).click();
  await socialSearch.waitFor();
  await socialSearch.getByRole('button', { name: 'Back to feed', exact: true }).click();
  await page.locator('.social-toolbar').waitFor();
  assert.equal(await page.locator('.social-search-page').count(), 0, 'Back to feed closes Social search');

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width}px`);
  }
  assert.deepEqual(errors, [], 'no uncaught page errors during member search');
  await browser.close();
  console.log('User search browser fixtures passed: debounced @username/display-name search, privacy-safe result cards with verified/student/Early Supporter badges, public city/state, Message request, Follow toggle, empty/error/offline/cached states, View profile navigation, dedicated Social Search with People/Posts/Communities filters and 320/390/1440 layouts. No real members, messages or network were used.');
} catch (error) {
  await browser.close();
  throw error;
}