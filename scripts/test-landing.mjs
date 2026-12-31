import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = readFileSync(new URL('../web/landing/src/waitlistClient.ts', import.meta.url), 'utf8');

function loadWaitlistModule(rpc) {
  const prepared = source.replaceAll('import.meta.env', '__env');
  const compiled = ts.transpileModule(prepared, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const calls = [];
  const createClientCalls = [];
  const fakeClient = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return rpc ? await rpc(name, args) : { data: { status: 'joined' }, error: null };
    },
  };
  const fakeRequire = (specifier) => {
    if (specifier === '@supabase/supabase-js') {
      return {
        createClient: (url, key, options) => {
          createClientCalls.push({ url, key, options });
          return fakeClient;
        },
      };
    }
    if (specifier.endsWith('backendConfig')) {
      return {
        backendUrl: 'https://gnzjjlwkzouppyrmxtoq.supabase.co',
        backendPublishableKey: 'sb_publishable_test',
      };
    }
    throw new Error(`Unexpected import in waitlistClient: ${specifier}`);
  };
  new Function('require', 'module', 'exports', '__env', compiled)(fakeRequire, module, module.exports, {});
  return { ...module.exports, calls, createClientCalls };
}

let checks = 0;

// Validation and payload normalisation mirror the server constraints.
{
  const client = loadWaitlistModule();
  const empty = client.emptyWaitlistValues();
  assert.equal(empty.country, 'NG');
  assert.equal(empty.roleIntent, 'regular');
  assert.equal(empty.consent, false);
  assert.equal(client.emptyWaitlistValues('SIGNAL-AB12').referralCode, 'SIGNAL-AB12');

  const emptyErrors = client.validateWaitlistValues(empty);
  assert.equal(emptyErrors.email, 'Enter your email address.');
  assert.equal(emptyErrors.consent, 'Please agree to be contacted about early access.');
  checks += 3;

  const invalid = {
    ...empty,
    email: 'not-an-email',
    name: 'a'.repeat(81),
    roleIntent: 'unknown',
    state: 'L',
    country: 'ng',
    referralCode: 'A',
    consent: false,
  };
  const invalidErrors = client.validateWaitlistValues(invalid);
  for (const field of ['email', 'name', 'roleIntent', 'state', 'country', 'referralCode', 'consent']) {
    assert.ok(invalidErrors[field], `Expected validation error for ${field}`);
    checks += 1;
  }
  assert.equal(client.validateWaitlistValues({ ...empty, email: 'ada@example.com', consent: true }).email, undefined);
  assert.equal(client.validateWaitlistValues({ ...empty, email: 'ada@example.com', consent: true }).consent, undefined);
  checks += 2;

  const payload = client.buildWaitlistPayload({
    ...empty,
    email: '  Ada@Example.com ',
    name: '  Ada Okafor  ',
    roleIntent: 'provider',
    state: ' Lagos ',
    country: 'NG',
    referralCode: ' signal-ab12 ',
    consent: true,
  });
  assert.deepEqual(payload, {
    email: 'Ada@Example.com',
    name: 'Ada Okafor',
    roleIntent: 'provider',
    state: 'Lagos',
    country: 'NG',
    referralCode: 'SIGNAL-AB12',
    consent: true,
  });
  const sparse = client.buildWaitlistPayload({ ...empty, email: 'ada@example.com', consent: true });
  assert.deepEqual(sparse, {
    email: 'ada@example.com',
    name: null,
    roleIntent: 'regular',
    state: null,
    country: 'NG',
    referralCode: null,
    consent: true,
  });
  checks += 2;

  const roleLabels = client.WAITLIST_ROLES.map((role) => role.label);
  assert.deepEqual(roleLabels, ['Student', 'Regular', 'Provider/Business', 'News Reporter', 'Sponsor/Benefactor']);
  assert.ok(client.WAITLIST_COUNTRIES.some((country) => country.code === 'NG' && country.name === 'Nigeria'));
  checks += 2;
}

// The RPC payload uses the exact server argument names and returns both status shapes.
{
  const client = loadWaitlistModule();
  const payload = {
    email: 'ada@example.com',
    name: 'Ada Okafor',
    roleIntent: 'sponsor',
    state: 'Lagos',
    country: 'NG',
    referralCode: 'SIGNAL-AB12',
    consent: true,
  };
  const result = await client.joinEarlyAccessWaitlist(payload);
  assert.deepEqual(result, { status: 'joined' });
  assert.deepEqual(client.calls, [{
    name: 'join_waitlist',
    args: {
      p_email: 'ada@example.com',
      p_name: 'Ada Okafor',
      p_role_intent: 'sponsor',
      p_state: 'Lagos',
      p_country: 'NG',
      p_referral_code: 'SIGNAL-AB12',
      p_consent: true,
    },
  }]);
  assert.equal(client.createClientCalls.length, 1);
  assert.equal(client.createClientCalls[0].url, 'https://gnzjjlwkzouppyrmxtoq.supabase.co');
  assert.equal(client.createClientCalls[0].key, 'sb_publishable_test');
  assert.equal(client.createClientCalls[0].options.auth.persistSession, false);
  assert.equal(client.createClientCalls[0].options.auth.autoRefreshToken, false);
  checks += 6;

  const duplicateClient = loadWaitlistModule(async () => ({ data: [{ status: 'already_on_waitlist' }], error: null }));
  assert.deepEqual(await duplicateClient.joinEarlyAccessWaitlist(payload), { status: 'already_on_waitlist' });
  checks += 1;
}

// Server field errors map to the right waitlist field; unknown failures stay generic.
{
  const mappings = [
    ['waitlist_consent_required', 'consent', 'Please agree to be contacted about early access.'],
    ['invalid_waitlist_email', 'email', 'Enter a valid email address.'],
    ['invalid_waitlist_name', 'name', 'Keep your name under 80 characters.'],
    ['invalid_waitlist_role', 'roleIntent', 'Choose the option that fits you best.'],
    ['invalid_waitlist_state', 'state', 'Enter a state or region between 2 and 60 characters.'],
    ['invalid_waitlist_country', 'country', 'Choose your country.'],
    ['invalid_waitlist_referral', 'referralCode', 'Referral codes are 2 to 40 characters.'],
  ];
  for (const [code, field, message] of mappings) {
    const client = loadWaitlistModule(async () => ({ data: null, error: { message: code, details: null, hint: null, code: 'P0001' } }));
    await assert.rejects(
      () => client.joinEarlyAccessWaitlist({ email: 'ada@example.com', name: null, roleIntent: 'regular', state: null, country: 'NG', referralCode: null, consent: true }),
      (error) => error instanceof client.WaitlistError && error.kind === 'field' && error.field === field && error.message === message,
    );
    checks += 1;
  }

  const genericClient = loadWaitlistModule(async () => ({ data: null, error: { message: 'unexpected', details: null, hint: null, code: '500' } }));
  await assert.rejects(
    () => genericClient.joinEarlyAccessWaitlist({ email: 'ada@example.com', name: null, roleIntent: 'regular', state: null, country: 'NG', referralCode: null, consent: true }),
    { message: "We couldn't add you to the waitlist. Try again." },
  );
  checks += 1;

  const malformedClient = loadWaitlistModule(async () => ({ data: { status: 'unknown' }, error: null }));
  await assert.rejects(
    () => malformedClient.joinEarlyAccessWaitlist({ email: 'ada@example.com', name: null, roleIntent: 'regular', state: null, country: 'NG', referralCode: null, consent: true }),
    { message: "We couldn't confirm your place on the waitlist. Try again." },
  );
  checks += 1;

  const networkClient = loadWaitlistModule(async () => { throw new Error('network down'); });
  await assert.rejects(
    () => networkClient.joinEarlyAccessWaitlist({ email: 'ada@example.com', name: null, roleIntent: 'regular', state: null, country: 'NG', referralCode: null, consent: true }),
    { message: "We couldn't reach the waitlist. Check your connection and try again." },
  );
  checks += 1;
}

// Offline submissions are rejected before any request is attempted.
{
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  try {
    const client = loadWaitlistModule();
    await assert.rejects(
      () => client.joinEarlyAccessWaitlist({ email: 'ada@example.com', name: null, roleIntent: 'regular', state: null, country: 'NG', referralCode: null, consent: true }),
      (error) => error instanceof client.WaitlistError && error.kind === 'offline' && error.message === "You're offline. Check your connection and try again.",
    );
    assert.equal(client.calls.length, 0);
    checks += 2;
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  }
}

// Required landing assets are documented and the legal pages never invent a contact email.
{
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const requiredScreens = [
    'splash.png', 'home.png', 'services-markets.png', 'social-feed.png', 'communities.png',
    'student-community.png', 'career-linkup.png', 'news.png', 'sponsor-portal.png', 'earn-crypto.png',
    'settings-notifications.png', 'edit-profile.png', 'billing.png',
  ];
  const readme = read('../web/landing/public/screenshots/README.md');
  for (const file of requiredScreens) {
    assert.ok(readme.includes(`\`${file}\``), `Screenshot README must list ${file}`);
    checks += 1;
  }
  for (const page of ['privacy.html', 'terms.html', 'contact.html']) {
    const html = read(`../web/landing/public/legal/${page}`);
    assert.ok(html.includes('../index.html') && html.includes('./legal.css'), `${page} must link back to the landing page and load the legal stylesheet.`);
    assert.ok(!/mailto:/i.test(html) && !/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(html), `${page} must not invent a contact email.`);
    checks += 2;
  }
  const contact = read('../web/landing/public/legal/contact.html');
  assert.ok(contact.includes('https://github.com/DorisTech-alt/project-signal-/issues'), 'Contact page must link the verified public issue tracker.');
  checks += 1;

  const brandMotto = 'Awaken. Arise. Impact.';
  const brandAim = 'To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.';
  const brandMeaning = 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.';
  const landingSource = read('../web/landing/src/App.tsx');
  const privacy = read('../web/landing/public/legal/privacy.html');
  assert.ok(landingSource.includes(brandMotto) && landingSource.includes(brandAim) && landingSource.includes(brandMeaning) && landingSource.includes('id="about"'), 'Landing must include the exact Project Goke motto, aim and Yoruba name meaning in its mission section.');
  assert.ok(privacy.includes(brandMeaning) && privacy.includes('Project Goke') && !privacy.includes('Project Signal'), 'Landing privacy summary must include the exact Project Goke name meaning.');
  checks += 2;
}

console.log(`Landing tests passed: ${checks} checks covering waitlist validation, payload mapping, RPC contract, duplicates, field/offline/network errors, legal links and the required screenshot manifest.`);
