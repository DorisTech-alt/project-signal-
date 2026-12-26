import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../web/admin/src/components/SponsorReviewPanel.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
}).outputText;

let platform = 'web', android = false, queueCalls = 0, waitForEffect = null;
const React = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
};
const modules = {
  'react': {
    ...React,
    useEffect: (effect) => { waitForEffect = effect; },
    useState: (initial) => [initial, () => {}],
  },
  '@capacitor/core': { Capacitor: { getPlatform: () => platform } },
  '../lib/deviceNotifications': { isAndroidDevice: () => android },
  '../services/productApi': {
    getSponsorReviewQueue: async () => { queueCalls++; return []; },
    reviewSponsorRequest: async () => ({ status: 'approved' }),
  },
  '../lib/presentation': { formatStatus: (value) => value },
  './PrivatePhoto': () => null,
  'lucide-react': { RefreshCw: 'RefreshCw', ShieldCheck: 'ShieldCheck' },
};
const mod = { exports: {} };
new Function('require', 'module', 'exports', 'React', compiled)(name => modules[name], mod, mod.exports, React);
const SponsorReviewPanel = mod.exports.default;

function describe(node) {
  if (node == null || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(describe).join(' ');
  return `${typeof node.type === 'string' ? node.type : 'Component'} ${node.props?.['aria-label'] ?? ''} ${describe(node.props?.children)}`;
}

const render = async (roles, aal) => {
  queueCalls = 0;
  waitForEffect = null;
  const output = SponsorReviewPanel({ roles, aal });
  if (waitForEffect) waitForEffect();
  await Promise.resolve();
  await Promise.resolve();
  return { output, text: describe(output) };
};

let result = await render(['admin'], 'aal2');
assert.notEqual(result.output, null, 'Web admin with MFA renders the review panel.');
assert.ok(result.text.includes('Sponsor contribution review'), 'Web admin with MFA sees sponsor review controls.');
assert.equal(queueCalls, 1);

platform = 'android'; android = true;
result = await render(['admin'], 'aal2');
assert.equal(result.output, null, 'Sponsor review is absent from Android APK routes.');
assert.equal(queueCalls, 0, 'Native Android must not load the sponsor review queue.');

platform = 'web'; android = true;
result = await render(['admin'], 'aal2');
assert.equal(result.output, null, 'A native WebView platform cannot open sponsor review even if Capacitor reports web.');
assert.equal(queueCalls, 0);

android = false;
assert.equal((await render(['admin'], 'aal1')).output, null, 'Unverified MFA session cannot open sponsor review.');
assert.equal(queueCalls, 0);
assert.equal((await render(['moderator'], 'aal2')).output, null, 'Non-admin staff cannot open sponsor review.');
assert.equal(queueCalls, 0);

console.log('Sponsor portal review gating checks passed: web-only administrator MFA access; no APK route or review queue load on native Android, unverified MFA, or non-admin roles. All backend responses are fixtures.');
