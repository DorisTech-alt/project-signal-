const AUTH_USERS = {
  user: {
    id: '10000000-0000-4000-8000-000000000001',
    email: 'photo@example.invalid',
    displayName: 'Fixture member',
  },
  admin: {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'admin@example.invalid',
    displayName: 'Fixture administrator',
  },
  reviewer: {
    id: '10000000-0000-4000-8000-000000000003',
    email: 'reviewer@example.invalid',
    displayName: 'Fixture reviewer',
  },
};

const SCREEN_TARGETS = {
  home: { label: 'Home', selector: '#page-title' },
  social: { label: 'Social', selector: '#page-title' },
  explore: { label: 'Explore', heading: 'Explore needs', selector: '#page-title' },
  create: { label: 'Describe a need', selector: '#page-title' },
  provider: { label: 'For providers', heading: 'My services', selector: '#page-title' },
  trust: { label: 'Trust & safety', selector: '#page-title' },
  privacy: { label: 'Privacy & controls', heading: 'Privacy & account controls', selector: '#page-title' },
  services: { label: 'Services', heading: 'Local services', selector: '#page-title' },
  communities: { label: 'Communities', selector: '#page-title' },
  news: { label: 'News', heading: 'News and updates', selector: '#page-title' },
  earn: { label: 'Earn', heading: 'Paid surveys and testing', selector: '#page-title' },
  crypto: { label: 'Crypto Earn', heading: 'Official crypto campaigns', selector: '#page-title' },
  sponsor: { label: 'Sponsor Portal', selector: '#page-title' },
  messages: { label: 'Messages', selector: '.messaging-panel' },
  notifications: { label: 'Notifications', selector: '#page-title' },
  account: { account: true, selector: '#settings-account-title' },
  settings: { account: true, selector: '#settings-account-title' },
  kyc: { account: true, verification: true, selector: '.settings-detail-page' },
};

function screenKey(screen) {
  return String(screen).trim().toLowerCase();
}

function readyLocator(page, contract) {
  const locator = page.locator(contract.selector);
  return contract.selector === '#page-title' ? locator.filter({ hasText: contract.heading || contract.label }) : locator;
}

async function clickWithDiagnostics(page, target, description) {
  try {
    await target.click();
  } catch (error) {
    if (/intercepts pointer events/i.test(String(error?.message ?? error))) {
      const elements = await page.evaluate(() => {
        const describe = element => {
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            rect: {
              x: rect.x,
              y: rect.y,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            },
            computed: {
              display: style.display,
              visibility: style.visibility,
              pointerEvents: style.pointerEvents,
              zIndex: style.zIndex,
              position: style.position,
            },
          };
        };
        return {
          viewport: { width: innerWidth, height: innerHeight },
          sidebar: describe(document.querySelector('#primary-navigation')),
          bottomNavigation: describe(document.querySelector('.mobile-nav')),
        };
      });
      const intendedTarget = await target.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          description: element.getAttribute('aria-label') || element.textContent?.trim() || element.tagName,
          rect: {
            x: rect.x,
            y: rect.y,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          },
          computed: {
            display: style.display,
            visibility: style.visibility,
            pointerEvents: style.pointerEvents,
            zIndex: style.zIndex,
            position: style.position,
          },
        };
      }).catch(cause => ({ unavailable: cause.message }));
      console.error(
        '[navigateTo] Playwright reported a click target intercepting pointer events.',
        JSON.stringify({
          target: description,
          url: page.url(),
          ...elements,
          intendedTarget,
        }, null, 2),
      );
    }
    throw error;
  }
}

async function waitForScreen(page, screen, contract) {
  try {
    await readyLocator(page, contract).first().waitFor({ state: 'visible', timeout: 10000 });
  } catch (error) {
    const body = await page.locator('body').innerText({ timeout: 2000 }).catch(() => '');
    throw new Error(
      'navigateTo("' + screen + '") did not render its expected screen.\n' +
      'URL: ' + page.url() + '\n' +
      'Expected selector: ' + contract.selector + '\n' +
      'Page text:\n' + body.slice(0, 1600),
      { cause: error },
    );
  }
}

/**
 * Install an isolated Supabase test session for a user, admin, or reviewer.
 *
 * Call after the test's initial page.goto() so the initial hash route is still
 * exercised. This writes the session, clears device/session-lock state left by
 * a previous fixture user, reloads the same URL, and waits for the signed-in
 * account indicator before returning.
 */
export async function setupAuth(page, role, target = 'app') {
  const fixture = AUTH_USERS[role];
  if (!fixture) {
    throw new Error('setupAuth role must be "user", "admin", or "reviewer". Received: ' + role);
  }
  if (!/^https?:/.test(page.url())) {
    throw new Error('setupAuth requires the app to be open first. Current URL: ' + page.url());
  }

  const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
  const projectRef = new URL(backend).hostname.split('.')[0];
  const storageKey = 'sb-' + projectRef + '-auth-token';
  const user = {
    id: fixture.id,
    email: fixture.email,
    aud: 'authenticated',
    role: 'authenticated',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: {
      provider: 'email',
      providers: ['email'],
      project_signal_test_role: role,
      roles: role === 'user' ? ['requester'] : role === 'admin' ? ['admin'] : ['campaign_reviewer'],
    },
    user_metadata: { display_name: fixture.displayName },
    factors: [],
  };
  const now = Math.floor(Date.now() / 1000);
  const tokenPayload = {
    sub: user.id,
    email: user.email,
    role: 'authenticated',
    aal: 'aal1',
    exp: now + 3600,
    session_id: '20000000-0000-4000-8000-' + String(({ user: 1, admin: 2, reviewer: 3 })[role]).padStart(12, '0'),
    app_metadata: user.app_metadata,
    user_metadata: user.user_metadata,
  };
  const token = [
    'e30',
    Buffer.from(JSON.stringify(tokenPayload)).toString('base64url'),
    'fixture',
  ].join('.');
  const session = {
    access_token: token,
    refresh_token: 'fixture-refresh-' + role,
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: 'bearer',
    user,
  };

  await page.evaluate(({ storageKey, session }) => {
    for (const key of Object.keys(localStorage)) {
      if (
        key === storageKey ||
        (/^sb-.+-auth-token$/.test(key)) ||
        key === 'signal:session-lock-user' ||
        key === 'signal:device-id' ||
        key === 'signal:push-enabled' ||
        key.startsWith('signal:device:')
      ) {
        localStorage.removeItem(key);
      }
    }
    localStorage.setItem('signal:introduction:v1', 'done');
    localStorage.setItem(storageKey, JSON.stringify(session));
  }, { storageKey, session });

  await page.reload();
  if (target === 'sponsor') {
    await page.getByRole('button',{name:'Sign out',exact:true}).waitFor();
    return { user, session, storageKey };
  }
  const initials = fixture.email.slice(0, 2).toUpperCase();
  try {
    await page.waitForFunction(expected => {
      return document.querySelector('.profile-button span')?.textContent?.trim() === expected;
    }, initials, { timeout: 15000 });
  } catch (error) {
    const body = await page.locator('body').innerText({ timeout: 2000 }).catch(() => '');
    throw new Error(
      'setupAuth("' + role + '") could not confirm the authenticated app state.\n' +
      'URL: ' + page.url() + '\n' +
      'Expected signed-in profile initials: ' + initials + '\n' +
      'Page text:\n' + body.slice(0, 1600),
      { cause: error },
    );
  }

  return { user, session, storageKey };
}

/**
 * Navigate with the app's visible controls only. No hash mutation, history
 * manipulation, or synthetic browser events are used.
 */
export async function navigateTo(page, screen) {
  const key = screenKey(screen);
  const contract = SCREEN_TARGETS[key];
  if (!contract) {
    throw new Error('navigateTo does not know screen "' + screen + '". Supported screens: ' +
      Object.keys(SCREEN_TARGETS).join(', '));
  }

  const ready = readyLocator(page, contract).first();
  if (await ready.isVisible().catch(() => false)) return;

  if (contract.account) {
    const accountButton = page.getByRole('button', { name: 'Open account and sign-in', exact: true });
    if (!(await page.locator('#settings-account-title').isVisible().catch(() => false))) {
      await clickWithDiagnostics(page, accountButton, 'Open account and sign-in');
      await page.locator('#settings-account-title').waitFor({ state: 'visible', timeout: 10000 });
    }
    if (contract.verification) {
      const verificationRow = page.locator('.settings-row').filter({ hasText: 'Verification' }).first();
      await clickWithDiagnostics(page, verificationRow, 'Settings → Verification');
    }
    await waitForScreen(page, key, contract);
    return;
  }

  // Use the configured Playwright viewport as the source of truth. In headless
  // Chromium, matchMedia can disagree with the emulated device viewport when
  // mobile emulation metadata is applied inconsistently.
  const configuredViewport = page.viewportSize();
  const isMobile = configuredViewport
    ? configuredViewport.width <= 820
    : await page.evaluate(() => window.matchMedia('(max-width: 820px)').matches);
  const sidebar = page.locator('#primary-navigation');
  const mobileNavigation = page.locator('.mobile-nav');

  if (isMobile) {
    const directItem = mobileNavigation.getByRole('button', { name: contract.label, exact: true });
    if (await directItem.count() && await directItem.isVisible().catch(() => false)) {
      await clickWithDiagnostics(page, directItem, 'Mobile navigation → ' + contract.label);
    } else {
      const sidebarOpen = await sidebar.evaluate(element => element.classList.contains('sidebar-open')).catch(() => false);
      if (!sidebarOpen) {
        const more = mobileNavigation.getByRole('button', { name: 'More navigation options', exact: true });
        await clickWithDiagnostics(page, more, 'More navigation options');
      }
      await sidebar.waitFor({ state: 'visible', timeout: 5000 });
      const item = sidebar.getByRole('button', { name: contract.label, exact: true });
      // The drawer can contain more navigation rows than fit in a phone viewport.
      // Scroll the real drawer to the requested item before clicking it.
      await item.scrollIntoViewIfNeeded();
      await clickWithDiagnostics(page, item, 'Mobile drawer → ' + contract.label);
    }
  } else {
    const item = sidebar.getByRole('button', { name: contract.label, exact: true });
    await clickWithDiagnostics(page, item, 'Desktop sidebar → ' + contract.label);
  }

  await waitForScreen(page, key, contract);
}
