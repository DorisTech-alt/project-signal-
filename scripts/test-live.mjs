import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
const config = readFileSync(new URL('../src/lib/backendConfig.ts',import.meta.url),'utf8');
const url = Deno.env.get('VITE_SUPABASE_URL') || config.match(/backendUrl = "([^"]+)"/)?.[1];
const key = Deno.env.get('VITE_SUPABASE_PUBLISHABLE_KEY') || config.match(/backendPublishableKey = "([^"]+)"/)?.[1];
if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
const client = createClient(url, key, { auth: { persistSession:false, autoRefreshToken:false } });
const invoke = async (name,body,headers={}) => {
  const response=await fetch(`${url}/functions/v1/${name}`,{signal:AbortSignal.timeout(20000),method:'POST',headers:{apikey:key,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  return response;
};
for (const feed of ['need_summary_feed','public_proposal_feed','service_listing_feed','service_review_feed','community_directory','news_feed','crypto_campaign_feed']) {
 const response=await invoke('public-feed',{feed,limit:50},{Origin:'https://localhost'});
 assert.equal(response.status,200,`${feed} is unavailable`);
 const rows=(await response.json()).data;
 assert.ok(Array.isArray(rows),`${feed} must return a list`);
 console.log(`Live feed passed: ${feed} (${rows.length} items).`);
 assert.equal(response.headers.get('Access-Control-Allow-Origin'),'https://localhost');
}
for (const feed of ['community_post_feed','funded_campaign_feed']) assert.equal((await invoke('public-feed',{feed})).status,403,`${feed} requires sign-in`);
assert.equal((await invoke('product-api',{action:'get_account_access'})).status,401);
assert.equal((await invoke('public-feed',{feed:'user_roles'})).status,400);
assert.equal((await invoke('public-feed',{feed:'news_feed'},{Origin:'https://unapproved.example'})).status,403);
for (const endpoint of ['submit-need','edit-need','close-need','submit-need-appeal','set-proposal-interest','set-contact-consent','get-contact-consent-status','get-consented-contact','get-provider-proposals','submit-privacy-request','submit-report','get-moderation-queue','get-appeal-queue','get-report-queue','read-audit-log','review-need','review-appeal','review-report','product-api','device-access','kyc-api','messaging-api']) {
 assert.equal((await invoke(endpoint,{})).status,401,`${endpoint} must reject signed-out requests`);
 const options=await fetch(`${url}/functions/v1/${endpoint}`,{signal:AbortSignal.timeout(20000),method:'OPTIONS',headers:{Origin:'https://localhost','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type'}});
 assert.ok([200,204].includes(options.status),`${endpoint} preflight unavailable: ${options.status}`);
 assert.equal(options.headers.get('Access-Control-Allow-Origin'),'https://localhost',`${endpoint} must allow the Android origin`);
}
console.log('Live public feeds, 22 protected endpoints, Android preflights, invalid feed and disallowed-origin checks passed.');
const email=Deno.env.get('TEST_USER_EMAIL'),password=Deno.env.get('TEST_USER_PASSWORD');
if(!email||!password){ console.log('Real-account password checks skipped: no dedicated TEST_USER_EMAIL and TEST_USER_PASSWORD. Full email/device verification requires a mailbox and on-device testing.'); Deno.exit(0); }
try {
  const {data,error}=await client.auth.signInWithPassword({email,password});
  assert.equal(error,null,'Dedicated test account login failed');
  assert.ok(data.session?.access_token);
  const headers={Authorization:`Bearer ${data.session.access_token}`};
  // A fresh password session is intentionally isolated until device email proof is verified.
  const device=await invoke('device-access',{action:'status'},headers);
  assert.equal(device.status,200);assert.equal((await device.json()).verified,false);
  const access=await invoke('product-api',{action:'get_account_access'},headers);
  assert.equal(access.status,401,'Password-only session must not bypass device verification');
  const staff=await invoke('product-api',{action:'get_operations_queue'},headers);
  assert.equal(staff.status,401,'Unverified password session must not access staff queues');
  const {error:signOutError}=await client.auth.signOut(); assert.equal(signOutError,null);
  assert.equal((await invoke('product-api',{action:'get_account_access'},headers)).status,401,'Signed-out session must be rejected');
  console.log('Real-account password validation, device-verification gating, staff denial and logout passed. Full OTP/device adoption was not attempted.');
} finally { await client.auth.signOut(); }
