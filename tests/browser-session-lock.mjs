import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { navigateTo } from './helpers/navigation.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const backendUrl=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
(async()=>{
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
const user={id:'10000000-0000-4000-8000-000000000001',email:'test@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
const token=[Buffer.from('{"alg":"HS256"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer',user};
let contact={email_for_contact:null,phone_for_contact:null},writes=0,otpRequests=0,passwordChecks=0,passwordUpdates=0,securityCodes=0;
let payoutBalance=20000,payoutRequests=0;
let releaseModules;const moduleGate=new Promise(resolve=>releaseModules=resolve);
await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
await context.route('https://localhost/**',async route=>{let p=new URL(route.request().url()).pathname;if(p.endsWith('.js'))await moduleGate;await route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
await context.route(`${backendUrl}/**`,async route=>{
 const req=route.request(),url=new URL(req.url());const body=req.postData()?JSON.parse(req.postData()):{};let data={},status=200;
 if(url.pathname.endsWith('/device-access'))data={verified:true};
 else if(url.pathname.endsWith('/token')){passwordChecks++;if(body.password==='wrong-current'){status=400;data={msg:'Invalid credentials',error_code:'invalid_credentials'};}else data=session;}
 else if(url.pathname.endsWith('/user')){if(req.method()==='PUT'){passwordUpdates++;assert.equal(body.current_password,'correct-password');assert.equal(body.password,'replacement-password');if(!body.nonce){status=400;data={msg:'Reauthentication needed',error_code:'reauthentication_needed'};}else{assert.equal(body.nonce,'654321');data=user;}}else data=user;}
 else if(url.pathname.endsWith('/reauthenticate')){securityCodes++;data={};}
 else if(url.pathname.endsWith('/otp')){otpRequests++;data={};}
 else if(url.pathname.endsWith('/private_contact_details')){if(req.method()==='POST'){writes++;assert.equal(body.user_id,user.id);assert.equal(body.email_for_contact,null);assert.equal(body.phone_for_contact,'+234 801 234 5678');assert.equal(body.phone,undefined);contact=body;}data=contact;}
 else if(url.pathname.endsWith('/payout_destinations'))data=[{id:'70000000-0000-4000-8000-000000000001',provider_ref:'fixture-destination',masked_label:'Test bank ••1234'}];
 else if(url.pathname.endsWith('/product-api')){switch(body.action){case 'get_account_access':data={data:{roles:['requester'],aal:'aal1'}};break;case 'get_my_age_status':data={data:{adultVerified:true}};break;case 'get_reward_balance':data={data:{ledger_kobo:20000,reserved_kobo:20000-payoutBalance,available_kobo:payoutBalance}};break;case 'get_product_review_queue':status=403;data={error:'Staff role required'};break;case 'request_payout':assert.equal(body.amountNaira,'100');assert.equal(body.destinationRef,'fixture-destination');payoutRequests++;payoutBalance-=10000;data={data:{id:'payout-fixture',status:'requested'}};break;default:data={data:[]};}}
 else if(url.pathname.endsWith('/public-feed'))data={data:[]};
 else if(url.pathname.endsWith('/rest/v1/profiles')&&url.searchParams.get('select')==='account_setup_completed')data={account_setup_completed:true};
 else if(url.pathname.includes('/rest/v1/'))data=[];
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),errors=[]; await page.clock.install();page.on('pageerror',e=>errors.push(e.message));
await page.goto('https://localhost/#account',{waitUntil:'commit'});await page.locator('#boot-splash').waitFor();
assert.equal(await page.locator('.boot-track').count(),1);assert.equal(await page.locator('#root').getAttribute('inert'),'');
await page.waitForTimeout(850);
await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.boot-track span').evaluate(e=>getComputedStyle(e).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
if(process.env.SPLASH_SCREENSHOT)await page.screenshot({path:process.env.SPLASH_SCREENSHOT});
releaseModules();
let splashDetached=false;
for(let attempt=0;attempt<200;attempt++){
 await new Promise(resolve=>setTimeout(resolve,10));
 await page.clock.runFor(50);
 if(await page.locator('#boot-splash').count()===0){splashDetached=true;break;}
}
assert.equal(splashDetached,true,'Boot splash is removed after its fade without leaving the app inert');
assert.equal(await page.locator('#root').getAttribute('inert'),null);
// Successful authentication lands on Home; open Settings with visible controls before asserting account content.
await page.getByLabel('Email address',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('correct-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
await navigateTo(page,'Settings');await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();

await page.clock.fastForward(299000);
assert.equal(await page.getByRole('heading',{name:'Welcome back',exact:true}).count(),0);
await page.clock.fastForward(1500);
await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0,'Private account content unmounted while locked');
assert.equal(await page.getByRole('button',{name:'Unlock with device',exact:true}).count(),0,'Web must not pretend to support device biometrics');
await page.reload();
await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
await page.getByRole('button',{name:'Sign in again',exact:true}).click();
await page.getByLabel('Email address',{exact:true}).waitFor();
assert.equal(await page.evaluate(()=>localStorage.getItem('signal:session-lock-user')),null);
await page.getByLabel('Email address',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('correct-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
await navigateTo(page,'Settings');
await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.clock.fastForward(240000);
await page.locator('.settings-row').filter({hasText:/^Security/}).click();await page.getByRole('heading',{name:'Security',exact:true}).waitFor();
await page.clock.fastForward(120000);
assert.equal(await page.getByRole('heading',{name:'Welcome back',exact:true}).count(),0,'Real interaction resets inactivity deadline');
await page.clock.fastForward(181000);
await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();

await context.addInitScript(() => {
 window.androidBridge = {};
 window.__unlockMode = 'cancel';
 window.__screenshotRoutes = [];
 window.__screenshotsAllowed = true;
 const pluginHeaders = [
  {name:'SignalUnlock',methods:[{name:'authenticate',rtype:'promise'}]},
  {name:'SignalFeedback',methods:[{name:'pulse',rtype:'promise'}]},
  {name:'Screenshot',methods:[{name:'isAllowed',rtype:'promise'},{name:'setAllowed',rtype:'promise'},{name:'setProtectedForRoute',rtype:'promise'}]}
 ];
 window.Capacitor = {
  PluginHeaders: pluginHeaders,
  getPlatform: () => 'android',
  isPluginAvailable: name => pluginHeaders.some(plugin => plugin.name === name),
  nativePromise: async (plugin, method, options) => {
   if (plugin === 'Screenshot') {
    if (method === 'isAllowed') return {allowed:window.__screenshotsAllowed};
    if (method === 'setAllowed') {
     window.__screenshotsAllowed = Boolean(options?.allowed);
     return {allowed:window.__screenshotsAllowed};
    }
    if (method === 'setProtectedForRoute') {
     const routeName = options?.routeName ?? null;
     window.__screenshotRoutes.push(routeName);
     return {protected:!window.__screenshotsAllowed || ['kyc','kyc-correction','otp','password','payment','seed-phrase','lock'].includes(routeName)};
    }
   }
   if (plugin !== 'SignalUnlock') return {};
   if (window.__unlockMode === 'cancel') throw new Error('Cancelled');
   return {verified:window.__unlockMode === 'success'};
  }
 };
});
await page.reload();
await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
await page.waitForFunction(()=>window.__screenshotRoutes.includes('lock'));
assert.equal(await page.evaluate(()=>window.__screenshotRoutes.at(-1)),'lock','The native screenshot protection route switches to lock while locked');
await page.getByRole('button',{name:'Unlock with device',exact:true}).click();
await page.getByText('Unlock was not completed. Retry or sign in again.',{exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0);
await page.evaluate(()=>window.__unlockMode='invalid');
await page.getByRole('button',{name:'Unlock with device',exact:true}).click();
await page.getByText('Unlock was not completed. Retry or sign in again.',{exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0);
await page.evaluate(()=>window.__unlockMode='success');
await page.getByRole('button',{name:'Unlock with device',exact:true}).click();
await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:/^Security/}).click();await page.getByRole('heading',{name:'Security',exact:true}).waitFor();
await page.waitForFunction(()=>window.__screenshotRoutes.includes('password'));
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.locator('.settings-row').filter({hasText:/^Edit profile/}).click();await page.getByRole('heading',{name:'Edit profile',exact:true}).waitFor();
await page.waitForFunction(()=>window.__screenshotRoutes.at(-1) === null);
await page.clock.fastForward(301000);
await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
await page.route(`${backendUrl}/auth/v1/user`,route=>route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({msg:'Session expired'})}));
await page.getByRole('button',{name:'Unlock with device',exact:true}).click();
await page.getByText('Session expired. Sign in again.',{exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0,'A device match cannot create a server session');
assert.deepEqual(errors,[]);
console.log('Session lock browser checks passed: five minute boundary, private content removed, reload lock, password fallback, activity resets timer; native bridge cancellation, invalid result, success and expired server session (fixtures).');
await browser.close();
})().catch(error=>{console.error(error);process.exitCode=1;});
