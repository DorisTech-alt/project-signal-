import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { navigateTo } from './helpers/navigation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true });
  const user = { id: '10000000-0000-4000-8000-000000000001', email: 'test@example.invalid', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString(), factors: [] };
  const token = ['e30', Buffer.from(JSON.stringify({ sub: user.id, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600, session_id: '20000000-0000-4000-8000-000000000001' })).toString('base64url'), 'fixture'].join('.');
  const session = { access_token: token, refresh_token: 'fixture-refresh', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user };
  await context.addInitScript(({ session, key }) => {
    localStorage.setItem('signal:introduction:v1', 'done');
    localStorage.setItem(key, JSON.stringify(session));
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !window.__offlineSyncOffline });
  }, { session, key: `sb-${new URL(backend).hostname.split('.')[0]}-auth-token` });

  const peerAda = '10000000-0000-4000-8000-000000000002';
  const peerBola = '10000000-0000-4000-8000-000000000003';
  const threadAda = '60000000-0000-4000-8000-000000000001';
  const threadBola = '60000000-0000-4000-8000-000000000002';
  const groupId = '50000000-0000-4000-8000-000000000001';
  const initialPostId = '30000000-0000-4000-8000-000000000001';
  const deltaPostId = '30000000-0000-4000-8000-000000000002';
  const now = Date.now();
  const date = new Date(now).toISOString();
  const baseMessages = Array.from({ length: 90 }, (_, index) => {
    const number = index + 1;
    return {
      id: `80000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
      sender_id: number % 5 === 0 ? user.id : peerAda,
      author_name: number % 5 === 0 ? 'You' : 'Ada Okafor',
      author_avatar_url: null,
      body: `Saved message ${String(number).padStart(2, '0')}`,
      media_id: null,
      created_at: new Date(now - (91 - number) * 60000).toISOString(),
    };
  });
  const deltaChatMessage = {
    id: '80000000-0000-4000-8000-000000000091',
    sender_id: peerAda,
    author_name: 'Ada Okafor',
    author_avatar_url: null,
    body: 'Fresh delta chat message',
    media_id: null,
    created_at: new Date(now - 5000).toISOString(),
  };
  const extraMessages = [];
  const timeline = () => [...baseMessages, ...extraMessages].sort((left, right) => Date.parse(left.created_at) - Date.parse(right.created_at) || left.id.localeCompare(right.id));
  const adaThread = {
    id: threadAda, requester_id: peerAda, recipient_id: user.id, status: 'accepted', updated_at: baseMessages.at(-1).created_at,
    peer_id: peerAda, display_name: 'Ada Okafor', avatar_url: null, last_message: 'Saved message 90', last_message_at: baseMessages.at(-1).created_at,
    last_message_sender_id: peerAda, unread_count: 0,
  };
  const bolaThread = {
    id: threadBola, requester_id: peerBola, recipient_id: user.id, status: 'accepted', updated_at: new Date(now - 7200000).toISOString(),
    peer_id: peerBola, display_name: 'Bola Adeyemi', avatar_url: null, last_message: 'Saved chat with Bola', last_message_at: new Date(now - 7200000).toISOString(),
    last_message_sender_id: peerBola, unread_count: 0,
  };
  const group = {
    id: groupId, slug: 'local-skills', name: 'General Service Community', description: 'Discuss useful skills.',
    rules: 'Keep discussions respectful and protect private information.', category_key: 'General services', access_type: 'open', created_at: date,
  };
  const initialPost = {
    id: initialPostId, community_id: groupId, community_slug: 'local-skills', author_name: 'Ngozi Eze', author_avatar_url: null,
    is_own: false, body: 'First cached group post', created_at: new Date(now - 3600000).toISOString(),
  };
  const deltaPost = {
    id: deltaPostId, community_id: groupId, community_slug: 'local-skills', author_name: 'Ngozi Eze', author_avatar_url: null,
    is_own: false, body: 'Fresh delta group post', created_at: new Date(now - 1000).toISOString(),
  };

  let offline = false;
  const offlineRequests = [];
  const messagingCalls = [];
  const feedCalls = [];
  const productCalls = [];
  const messagesBeforeCursor = body => {
    const rows = timeline();
    if (body.beforeId) {
      const index = rows.findIndex(message => message.id === body.beforeId);
      if (index >= 0) return rows.slice(0, index).slice(-30).reverse();
    }
    return rows.filter(message => Date.parse(message.created_at) < Date.parse(body.before)).slice(-30).reverse();
  };
  const messagesAfterCursor = body => {
    const rows = timeline();
    if (body.afterId) {
      const index = rows.findIndex(message => message.id === body.afterId);
      if (index >= 0) return rows.slice(index + 1).reverse();
    }
    return rows.filter(message => Date.parse(message.created_at) > Date.parse(body.after)).reverse();
  };

  await context.route('https://localhost/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    return route.fulfill({ path: path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname)) });
  });
  await context.route(`${backend}/**`, async route => {
    const req = route.request();
    const url = new URL(req.url());
    let body = {};
    try {
      body = req.postData() && req.headers()['content-type']?.includes('application/json') ? JSON.parse(req.postData()) : {};
    } catch { body = {}; }
    if (offline) {
      offlineRequests.push({ path: url.pathname, body });
      return route.abort('internetdisconnected');
    }
    let data = { data: [] };
    let status = 200;
    if (url.pathname.endsWith('/device-access')) data = { verified: true };
    else if (url.pathname.endsWith('/auth/v1/user')) data = user;
    else if (url.pathname.endsWith('/auth/v1/logout')) data = {};
    else if (url.pathname.endsWith('/product-api')) {
      productCalls.push(body);
      switch (body.action) {
        case 'get_account_access': data = { data: { roles: ['requester'], aal: 'aal1' } }; break;
        case 'get_my_age_status': data = { data: { adultVerified: true, accountType: 'regular', ageStatus: 'adult', studentVerified: false, sellingAllowed: true } }; break;
        case 'get_student_verification': data = { data: null }; break;
        case 'get_news_reporter_status': data = { data: { accountType: 'regular', status: 'approved', reviewReason: null, reviewedAt: null } }; break;
        case 'get_my_community_occupation_access': data = { data: { eligible: true, occupation: 'Phone repair technician', category: 'artisan', requests: [] } }; break;
        case 'get_my_blocked_users': data = { data: [] }; break;
        default: data = { data: {} };
      }
    } else if (url.pathname.endsWith('/kyc-api')) data = { data: [] };
    else if (url.pathname.endsWith('/public-feed')) {
      feedCalls.push(body);
      if (body.feed === 'community_directory') data = { data: [group] };
      else if (body.feed === 'community_post_feed') {
        if (body.communityId === groupId && body.after) data = { data: [deltaPost] };
        else if (body.communityId === groupId) data = { data: [initialPost] };
        else data = { data: [initialPost] };
      } else data = { data: [] };
    } else if (url.pathname.includes('/rest/v1/community_memberships')) data = [{ community_id: groupId, status: 'active' }];
    else if (url.pathname.includes('/rest/v1/')) data = [];
    else if (url.pathname.endsWith('/messaging-api')) {
      messagingCalls.push(body);
      if (body.action === 'inbox') {
        const syncedAt = new Date().toISOString();
        if (body.updatedAfter) {
          const updatedAt = new Date().toISOString();
          data = { data: { threads: [{ ...adaThread, updated_at: updatedAt, last_message: 'Fresh delta message from Ada', last_message_at: updatedAt, unread_count: 1 }], blockedPeerIds: [], syncedAt, delta: true } };
        } else {
          data = { data: { threads: [adaThread, bolaThread], blockedPeerIds: [], syncedAt, delta: false } };
        }
      } else if (body.action === 'messages') {
        if (body.after) {
          if (!extraMessages.some(message => message.id === deltaChatMessage.id)) extraMessages.push(deltaChatMessage);
          data = { data: messagesAfterCursor(body) };
        } else if (body.before) data = { data: messagesBeforeCursor(body) };
        else data = { data: timeline().slice(-30).reverse() };
      } else data = { data: { saved: true } };
    }
    await route.fulfill({ status, json: data });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const cacheRecords = () => page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open('project-signal-offline', 1);
    request.onerror = () => resolve([]);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('cache')) { db.close(); resolve([]); return; }
      const tx = db.transaction('cache', 'readonly');
      const all = tx.objectStore('cache').getAll();
      all.onsuccess = () => { db.close(); resolve(all.result); };
      all.onerror = () => { db.close(); resolve([]); };
    };
  }));
  const waitForCache = async (predicate, label) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const rows = await cacheRecords();
      if (predicate(rows)) return rows;
      await page.waitForTimeout(50);
    }
    throw new Error(`Timed out waiting for offline cache: ${label}`);
  };

  await page.goto('https://localhost/#account');
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 10000 });

  // First online visit populates IndexedDB with both conversations and threads.
  await navigateTo(page, 'Messages');
  await page.getByRole('button', { name: 'Open conversation with Bola Adeyemi', exact: true }).waitFor();
  assert.equal(messagingCalls.some(call => call.action === 'inbox' && !call.updatedAfter), true, 'first inbox open performs a full fetch');
  await page.getByRole('button', { name: 'Open conversation with Ada Okafor', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 90', { exact: true }).waitFor();
  assert.equal(messagingCalls.some(call => call.action === 'messages' && !call.after && !call.before), true, 'first thread open performs a full fetch');
  await page.getByRole('button', { name: 'Older messages', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 31', { exact: true }).waitFor();
  const initialBeforeCalls = messagingCalls.filter(call => call.action === 'messages' && call.before);
  assert.equal(initialBeforeCalls.length, 1, 'older messages page is fetched from the server');
  assert.ok(initialBeforeCalls[0].before && initialBeforeCalls[0].beforeId, 'older pagination sends a stable cursor');

  // Communities first online visit caches directory, membership, feed and group posts.
  await navigateTo(page, 'Communities');
  await page.getByRole('heading', { name: 'General Service Community', exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Open group', exact: true }).click();
  await page.locator('.community-feed-list').getByText('First cached group post', { exact: true }).waitFor();
  const feedPostCalls = feedCalls.filter(call => call.feed === 'community_post_feed');
  assert.equal(feedPostCalls.length, 1, 'first group open fetches the feed once');
  assert.equal(feedPostCalls[0].communityId, undefined, 'initial group feed fetch is not a delta request');
  await waitForCache(rows => {
    const messageCache = rows.find(row => row.scope === 'messages' && row.itemId === `thread:${threadAda}`);
    const groupCache = rows.find(row => row.scope === 'group-posts' && row.itemId === groupId);
    const inboxMeta = rows.find(row => row.scope === 'sync' && row.itemId === 'inbox');
    const threadMeta = rows.find(row => row.scope === 'sync' && row.itemId === `thread:${threadAda}`);
    const communityMeta = rows.find(row => row.scope === 'sync' && row.itemId === 'communities');
    const groupMeta = rows.find(row => row.scope === 'sync' && row.itemId === `posts:${groupId}`);
    return Array.isArray(messageCache?.value) && messageCache.value.length === 60
      && Array.isArray(groupCache?.value) && groupCache.value.length === 1
      && Boolean(inboxMeta?.value?.last_synced_at)
      && Boolean(threadMeta?.value?.last_message_id)
      && Array.isArray(communityMeta?.value?.blocked_peer_ids)
      && Boolean(groupMeta?.value?.last_post_id);
  }, 'initial conversation, group and sync records');

  // Going offline and opening fresh screens must render the local cache with banners.
  offline = true;
  await page.evaluate(() => { window.__offlineSyncOffline = true; window.dispatchEvent(new Event('offline')); });
  await page.locator('.cg-offline').getByText("You're offline. Showing saved groups and posts.", { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Refresh feed', exact: true }).isDisabled(), true, 'offline group refresh is disabled');
  assert.equal(await page.getByRole('button', { name: 'Post to community', exact: true }).isDisabled(), true, 'offline group posting is disabled');
  const offlineCounts = { messaging: messagingCalls.length, feed: feedCalls.length, product: productCalls.length };

  await navigateTo(page, 'Messages');
  await page.getByRole('button', { name: 'Open conversation with Ada Okafor', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open conversation with Bola Adeyemi', exact: true }).waitFor();
  await page.locator('.mp-offline').getByText("You're offline. Showing saved messages.", { exact: true }).waitFor();
  assert.equal(await page.locator('.mp-skeleton').count(), 0, 'cached conversations render without a loading skeleton offline');
  await page.getByRole('button', { name: 'Open conversation with Ada Okafor', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 90', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Older messages', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 31', { exact: true }).waitFor();

  await navigateTo(page, 'Communities');
  await page.getByRole('button', { name: 'Open group', exact: true }).waitFor();
  await page.locator('.cg-offline').getByText("You're offline. Showing saved groups and posts.", { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open group', exact: true }).click();
  await page.locator('.community-feed-list').getByText('First cached group post', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Refresh feed', exact: true }).isDisabled(), true, 'group refresh stays disabled offline');
  assert.deepEqual(offlineRequests, [], 'opening cached conversations and groups makes no network request while offline');
  assert.equal(messagingCalls.length, offlineCounts.messaging);
  assert.equal(feedCalls.length, offlineCounts.feed);
  assert.equal(productCalls.length, offlineCounts.product);

  // Reconnecting on the group screen runs a per-group delta request and merges new posts.
  offline = false;
  await page.evaluate(() => { window.__offlineSyncOffline = false; window.dispatchEvent(new Event('online')); });
  await page.locator('.community-feed-list').getByText('Fresh delta group post', { exact: true }).waitFor({ timeout: 15000 });
  await page.locator('.cg-offline').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.community-feed-list').getByText('First cached group post', { exact: true }).count(), 1, 'delta group posts keep cached posts');
  const groupDeltaCalls = feedCalls.filter(call => call.feed === 'community_post_feed' && call.communityId === groupId && call.after);
  assert.ok(groupDeltaCalls.length >= 1, 'group sync requests newer posts from the latest group cursor');
  assert.ok(groupDeltaCalls[0].afterId, 'group delta uses both timestamp and id cursor');
  const fullPostCallsAfterResume = feedCalls.slice(offlineCounts.feed).filter(call => call.feed === 'community_post_feed' && !call.communityId);
  assert.equal(fullPostCallsAfterResume.length, 0, 'group resume does not refetch the full post history');

  // Reopening Messages runs a delta inbox request and merges updated and unchanged threads.
  await navigateTo(page, 'Messages');
  await page.locator('.mp-thread-row').filter({ hasText: 'Ada Okafor' }).getByText('Fresh delta message from Ada', { exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await page.getByRole('button', { name: 'Open conversation with Bola Adeyemi', exact: true }).count(), 1, 'delta inbox keeps cached threads absent from the delta');
  const inboxDeltaCalls = messagingCalls.filter(call => call.action === 'inbox' && call.updatedAfter);
  assert.equal(inboxDeltaCalls.length, 1, 'warm inbox reopen uses updatedAfter delta');
  await page.getByRole('button', { name: 'Open conversation with Ada Okafor', exact: true }).click();
  await page.locator('.chat-stream').getByText('Fresh delta chat message', { exact: true }).waitFor({ timeout: 15000 });
  await page.locator('.chat-stream').getByText('Saved message 90', { exact: true }).waitFor();
  const deltaMessageCalls = messagingCalls.filter(call => call.action === 'messages' && call.after);
  assert.equal(deltaMessageCalls.length, 1, 'warm thread reopen uses after/afterId delta');
  assert.equal(deltaMessageCalls[0].afterId, baseMessages.at(-1).id, 'thread delta cursor points at the newest cached message');
  assert.ok(deltaMessageCalls[0].after, 'thread delta sends the newest cached timestamp');

  // Older history renders from the local cache first and only asks the server when exhausted.
  const beforeCallsBeforeLocalPaging = messagingCalls.filter(call => call.action === 'messages' && call.before).length;
  await page.getByRole('button', { name: 'Older messages', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 32', { exact: true }).waitFor();
  assert.equal(messagingCalls.filter(call => call.action === 'messages' && call.before).length, beforeCallsBeforeLocalPaging, 'older cached page is shown without a network call');
  await page.getByRole('button', { name: 'Older messages', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 31', { exact: true }).waitFor();
  assert.equal(messagingCalls.filter(call => call.action === 'messages' && call.before).length, beforeCallsBeforeLocalPaging, 'second cached older page stays local');
  await page.getByRole('button', { name: 'Older messages', exact: true }).click();
  await page.locator('.chat-stream').getByText('Saved message 01', { exact: true }).waitFor({ timeout: 15000 });
  const beforeCallsAfterCloudPaging = messagingCalls.filter(call => call.action === 'messages' && call.before);
  assert.equal(beforeCallsAfterCloudPaging.length, beforeCallsBeforeLocalPaging + 1, 'server is called only after cached history is exhausted');
  assert.ok(beforeCallsAfterCloudPaging.at(-1).before && beforeCallsAfterCloudPaging.at(-1).beforeId, 'cloud older page uses the oldest displayed message cursor');

  // Signing out clears the offline cache for the device.
  await navigateTo(page, 'Settings');
  await page.getByRole('heading', { name: 'Settings & privacy', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  const signOutDialog = page.getByRole('dialog', { name: 'Sign out of Project Signal?' });
  await signOutDialog.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor({ timeout: 15000 });
  await waitForCache(rows => rows.length === 0, 'sign out clears cached data');

  assert.deepEqual(errors, []);
  console.log('Offline sync browser checks passed: cache-first Messages and Communities, offline banners and disabled mutations, inbox/thread/group delta sync with cursors, local-first older message history then cloud fallback, and logout cache clearing. Responses are fixtures; no real message or group post was created.');
} finally {
  await browser.close();
}
