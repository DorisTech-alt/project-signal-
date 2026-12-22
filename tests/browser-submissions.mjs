import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url)),backend=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:true});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'test@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 const token=['e30',Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
 const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session,key})=>{localStorage.setItem('signal:introduction:v1','done');localStorage.setItem(key,JSON.stringify(session));},{session,key:`sb-${new URL(backend).hostname.split('.')[0]}-auth-token`});
 const id='30000000-0000-4000-8000-000000000001',needId='30000000-0000-4000-8000-000000000002';
 const proposal={id,public_summary_id:needId,provider_profile_id:'40000000-0000-4000-8000-000000000001',provider_label:'Fixture Repairs',title:'Home repair consultation',price_amount_kobo:500000,price_currency:'NGN',inclusions:'Consultation and diagnosis.',exclusions:'Parts and installation.',availability:'Weekdays',capacity:'One visit',cancellation_refund_terms:'Cancel 24 hours before.',check_disclosure:'Review provider credentials.',expires_at:'2030-12-31T00:00:00Z',terms_version:1,published_at:'2026-10-19T00:00:00Z'};
 let needCalls=0,privacyCalls=0,reportCalls=0,grantCalls=0,failDiscovery=true,consent={active:false};const needKeys=[],privacyKeys=[];
 const privateDetails={email_for_contact:user.email,phone_for_contact:null};const requests=[];
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const request=route.request(),url=new URL(request.url()),body=request.postData()?JSON.parse(request.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/private_contact_details'))data=privateDetails;
  else if(url.pathname.endsWith('/privacy_requests'))data=requests;
  else if(url.pathname.endsWith('/product-api'))data=body.action==='get_account_access'?{data:{roles:['requester'],aal:'aal1'}}:body.action==='get_my_age_status'?{data:{adultVerified:true}}:{data:{}};
  else if(url.pathname.endsWith('/submit-need')){needCalls++;needKeys.push(request.headers()['x-idempotency-key']);assert.equal(body.description,'I need a reliable local repair service.');assert.equal(body.area,'Yaba');assert.equal(body.over18,true);if(needCalls===1){status=503;data={error:'Temporary submission failure. Please retry.'};}else data={persisted:true,data:{id:needId,status:'pending',created_at:new Date().toISOString()}};}
  else if(url.pathname.endsWith('/submit-privacy-request')){privacyCalls++;privacyKeys.push(request.headers()['x-idempotency-key']);if(privacyCalls===1)data={};else{const entry={id,request_type:body.requestType,details:body.details,status:'received',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};requests.push(entry);data={persisted:true,data:entry};}}
  else if(url.pathname.endsWith('/submit-report')){reportCalls++;assert.equal(body.targetType,'need');assert.equal(body.targetId,needId);assert.ok(request.headers()['x-idempotency-key']);data={persisted:true,data:{report_id:id,status:'open',case_id:id}};}
  else if(url.pathname.endsWith('/set-proposal-interest')){assert.equal(body.interestLevel,'terms_review');assert.equal(body.proposalId,id);data={data:{proposal_id:id,interest_level:'terms_review',binding_purchase:false}};}
  else if(url.pathname.endsWith('/get-contact-consent-status'))data={data:consent};
  else if(url.pathname.endsWith('/set-contact-consent')){grantCalls++;consent=body.grant?{active:true,scope:body.scope,purpose:'discuss_proposal',expires_at:'2030-01-01T00:00:00Z'}:{active:false,revoked:true};data={data:consent};}
  else if(url.pathname.endsWith('/public-feed')){if(['need_summary_feed','public_proposal_feed'].includes(body.feed)&&failDiscovery){status=503;data={error:'Unavailable'};}else if(body.feed==='need_summary_feed')data={data:[{id:needId,category_key:'Repairs and services',broad_area_label:'Yaba',summary_text:'Local repair help is needed.',people_count:5,published_at:'2026-10-19T00:00:00Z'}]};else if(body.feed==='public_proposal_feed')data={data:[proposal]};}
  else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const button=name=>page.getByRole('button',{name,exact:true});
 const nav=async name=>{await page.locator('.side-nav').getByRole('button',{name,exact:true}).click();};
 await page.goto('https://localhost/#account');await page.getByRole('tab',{name:'Profile',exact:true}).waitFor();
 await nav('Describe a need');await page.locator('#need-description').fill('I need a reliable local repair service.');await page.locator('#need-area').fill('Yaba');await page.locator('#need-category').selectOption('Repairs and services');await button('Review need').click();
 await button('Submit for moderation').click();await page.getByText('This project is designed for adults aged 18 and above.',{exact:true}).waitFor();assert.equal(needCalls,0);
 await page.getByRole('checkbox',{name:/I confirm I am aged 18 or older/}).check();await page.getByRole('checkbox',{name:/I agree to submit this request for review/}).check();await button('Submit for moderation').click();await page.getByText('Temporary submission failure. Please retry.',{exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:'Your request was submitted.'}).count(),0);
 await button('Submit for moderation').click();await page.getByRole('heading',{name:'Your request was submitted.',exact:true}).waitFor();assert.equal(needCalls,2);assert.equal(needKeys[0],needKeys[1]);assert.ok(needKeys[0]);
 await nav('Discover');await page.getByRole('heading',{name:'We couldn’t load opportunities'}).waitFor();failDiscovery=false;await page.getByRole('alert').filter({has:page.getByRole('heading',{name:'We couldn’t load opportunities',exact:true})}).getByRole('button',{name:'Try again',exact:true}).click();await page.getByRole('heading',{name:'Local repair help is needed.'}).waitFor();await button('Report a concern').click();await button('Submit report').click();await page.getByText('Report received for human review.',{exact:false}).waitFor();assert.equal(reportCalls,1);
 await button('Read full terms').click();await page.getByRole('button',{name:/Ready to review terms/}).click();await button('Save interest').click();await page.getByRole('heading',{name:'Private contact settings'}).waitFor();
 assert.equal(await button('Grant time-limited consent').isDisabled(),true);await page.getByRole('checkbox',{name:/I explicitly authorise/}).check();await button('Grant time-limited consent').click();await button('Revoke consent').waitFor();await button('Revoke consent').click();await button('Grant time-limited consent').waitFor();assert.equal(grantCalls,2);assert.equal(consent.active,false);
 await page.getByRole('button',{name:'Privacy & controls',exact:true}).click();await page.locator('#privacy-request-type').selectOption('correction');assert.equal(await button('Submit privacy request').isDisabled(),true);await page.locator('#privacy-request-details').fill('Please correct my contact display information.');await button('Submit privacy request').click();await page.getByText('The server did not confirm the privacy request.',{exact:false}).waitFor();assert.equal(await page.getByText(/Your correction request was recorded/).count(),0);
 await button('Submit privacy request').click();await page.getByText(/Your correction request was recorded as received/).waitFor();assert.equal(privacyCalls,2);assert.equal(privacyKeys[0],privacyKeys[1]);assert.equal(requests.length,1);assert.deepEqual(errors,[]);
 console.log('Submission browser checks passed: age/terms guards, failed need retry with same request key, server-confirmed save, discovery retry, actual-target report, offer interest, explicit contact consent/revocation, correction validation and malformed privacy-response rejection. Backend responses are fixtures; no real request or consent was created.');
}finally{await browser.close();}
