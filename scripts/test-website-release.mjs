import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const script = await readFile(new URL('website/assets/site.js', root), 'utf8');
const html = await readFile(new URL('website/index.html', root), 'utf8');
const requiredIds = ['year', 'play-button', 'apk-button', 'release-status', 'download-hint', 'checksum', 'support-link'];
for (const id of requiredIds) assert.ok(new RegExp(`id=["']${id}["']`).test(html), `Website HTML is missing #${id}`);

const websiteRoot = new URL('website/', root);
const htmlPages = (await readdir(websiteRoot)).filter((file) => file.endsWith('.html'));
let localReferenceCount = 0;
for (const page of htmlPages) {
  const pageUrl = new URL(page, websiteRoot);
  const pageSource = await readFile(pageUrl, 'utf8');
  const references = [...pageSource.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)].map((match) => match[1]);
  for (const reference of references) {
    if (!reference || /^(?:#|https?:\/\/|mailto:|tel:|data:|javascript:)/i.test(reference)) continue;
    const target = new URL(reference.split('#')[0].split('?')[0], pageUrl);
    assert.ok(target.href.startsWith(websiteRoot.href), `Website reference escapes website directory: ${page} -> ${reference}`);
    await stat(fileURLToPath(target));
    localReferenceCount += 1;
  }
}

class MockClassList {
  values = new Set();
  add(value) { this.values.add(value); }
  remove(value) { this.values.delete(value); }
  contains(value) { return this.values.has(value); }
}
class MockElement {
  constructor() {
    this.attributes = new Map();
    this.classList = new MockClassList();
    this.textContent = '';
    this.hidden = false;
    this.href = '';
    this.target = '';
    this.rel = '';
    this.badge = { textContent: '' };
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === 'href') this.href = '';
    if (name === 'tabindex') this.tabIndex = undefined;
  }
  querySelector(selector) { return selector === '.button-status' ? this.badge : null; }
}

async function runWithRelease(release) {
  const elements = Object.fromEntries(requiredIds.map((id) => [id, new MockElement()]));
  const document = { getElementById: (id) => elements[id] ?? null };
  const fetch = async () => ({ ok: true, json: async () => release });
  vm.runInNewContext(script, { document, fetch, Date, String }, { filename: 'website/assets/site.js' });
  // Drain fetch().then().then() without relying on timers or network access.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  return elements;
}
function assertDisabled(element, message) {
  assert.equal(element.getAttribute('aria-disabled'), 'true', message);
  assert.equal(element.getAttribute('tabindex'), '-1', message);
  assert.equal(element.href, '', message);
  assert.ok(element.classList.contains('is-disabled'), message);
}

const development = await runWithRelease({
  status: 'development', version: null, releaseDate: null, apkUrl: null,
  apkBytes: null, sha256: null, playStoreUrl: null,
});
assertDisabled(development['play-button'], 'Google Play must remain disabled in development.');
assertDisabled(development['apk-button'], 'Direct APK must remain disabled in development.');

const released = await runWithRelease({
  status: 'released', version: '0.6.1', releaseDate: '2026-10-14',
  minimumAndroid: 'Android version confirmed by QA',
  apkUrl: 'https://downloads.example.org/project-signal-0.6.1.apk',
  apkBytes: 12345678,
  sha256: 'a'.repeat(64),
  playStoreUrl: 'https://play.google.com/store/apps/details?id=ng.projectsignal.app',
  supportEmail: 'support@example.org',
});
for (const id of ['play-button', 'apk-button']) {
  assert.equal(released[id].getAttribute('aria-disabled'), null, `${id} should be enabled for a valid release.`);
  assert.equal(released[id].target, '_blank');
  assert.equal(released[id].rel, 'noopener noreferrer');
  assert.ok(released[id].href.startsWith('https://'));
}
assert.equal(released['release-status'].textContent, 'Version 0.6.1 · 2026-10-14');
assert.equal(released.checksum.hidden, false);
assert.ok(released.checksum.textContent.endsWith('a'.repeat(64)));
assert.equal(released['support-link'].href, 'mailto:support@example.org');

const invalidArtifact = await runWithRelease({
  status: 'released', version: '0.6.1', apkUrl: 'https://downloads.example.org/bad.apk',
  apkBytes: 0, sha256: 'not-a-sha256',
  playStoreUrl: 'http://play.example.org/listing',
});
assertDisabled(invalidArtifact['apk-button'], 'APK must remain disabled without valid size and SHA-256.');
assertDisabled(invalidArtifact['play-button'], 'Non-HTTPS Play Store links must remain disabled.');

console.log(`Website tests passed: ${htmlPages.length} HTML pages and ${localReferenceCount} local references checked; development links stay disabled; valid HTTPS release links activate; checksum/size and URL gates reject invalid release metadata.`);
