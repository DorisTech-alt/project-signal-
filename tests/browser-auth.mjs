import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'npm:playwright@1.62.1');
const backendUrl=process.env.VITE_SUPABASE_URL||'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,headless:true,args:['--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage']});
try{
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
const user={id:'10000000-0000-4000-8000-000000000001',email:'test@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
let sequence=0;
function makeSession(method){const sid=`20000000-0000-4000-8000-${String(++sequence).padStart(12,'0')}`;const access_token=[Buffer.from('{"alg":"HS256"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:sid,amr:[{method,timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url'),'fixture'].join('.');return {access_token,refresh_token:`refresh-${sequence}`,expires_in:3600,token_type:'bearer',user};}
const grants=new Set(),trusted=new Set(),signups=[],otpRequests=[],proofs=[],passwordRequests=[],setupRequests=[];let updates=0,failUpdate=true,denyDevice=false,profileSetupPending=false;
function sid(token){return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).session_id;}
await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
await context.route('https://localhost/**',route=>{let p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
await context.route(`${backendUrl}/**`,async route=>{
 const req=route.request(),url=new URL(req.url()),body=req.postData()?JSON.parse(req.postData()):{};let data={},status=200;
 if(url.pathname.endsWith('/signup')){signups.push(body);if(body.email==='already@example.invalid'){status=422;data={msg:'User already registered',code:'user_already_exists'};}else{profileSetupPending=true;data={...user,identities:[{id:user.id}]};}}
 else if(url.pathname.endsWith('/token')){passwordRequests.push(body);if(body.password==='incorrect-password'){status=400;data={msg:'Invalid login credentials',error_code:'invalid_credentials'};}else data=makeSession('password');}
 else if(url.pathname.endsWith('/otp')){otpRequests.push(body);data={};}
 else if(url.pathname.endsWith('/verify')){proofs.push(body);if(body.token==='00000000'){status=403;data={msg:'Expired code',error_code:'otp_expired'};}else if(body.token==='11111111'){status=403;data={msg:'Invalid token',error_code:'invalid_token'};}else data=makeSession(body.type==='recovery'?'recovery':'otp');}
 else if(url.pathname.endsWith('/device-access')){
  const sessionId=sid(req.headers().authorization.replace(/^Bearer /,''));
  if(body.action==='status')data={verified:grants.has(sessionId)};
  else if(denyDevice){status=503;data={error:'Unavailable'};}
  else{assert.ok(/^[a-f0-9]{64}$/.test(body.device));const verified=Boolean(trusted.has(body.device)||body.proof);if(verified){trusted.add(body.device);grants.add(sessionId);}data={verified};}
 }
 else if(url.pathname.endsWith('/user')){if(req.method()==='PUT'){updates++;if(failUpdate){status=422;data={msg:'Rejected password',error_code:'same_password'};}else{data=user;trusted.clear();grants.clear();}}else data=user;}
 else if(url.pathname.endsWith('/product-api'))data=body.action==='get_account_access'?{data:{roles:['requester'],aal:'aal1'}}:body.action==='get_my_age_status'?{data:{adultVerified:false,accountType:'regular',ageStatus:'unverified'}}:{data:{}};
 else if(url.pathname.endsWith('/rpc/complete_account_setup')){setupRequests.push(body);profileSetupPending=false;status=204;}
 else if(url.pathname.endsWith('/profiles')&&url.searchParams.get('select')==='account_setup_completed')data={account_setup_completed:!profileSetupPending};
 else if(url.pathname.endsWith('/kyc-api')||url.pathname.endsWith('/public-feed'))data={data:[]};
 else if(url.pathname.includes('/rest/v1/'))data=[];
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install();await page.goto('https://localhost/#account');
const heading=name=>name==='Account overview'?page.getByRole('heading',{name:'Settings & privacy',exact:true}):page.getByRole('heading',{name,exact:true});const waitForHeading=async name=>{const target=heading(name).first();for(let attempt=0;attempt<200;attempt++){await page.clock.runFor(50);await new Promise(resolve=>setTimeout(resolve,5));if(await target.isVisible())return;}throw new Error(`Timed out waiting for heading: ${name}; matching count: ${await heading(name).count()}; current headings: ${await page.getByRole('heading').allTextContents()}`);};const button=name=>page.getByRole('button',{name,exact:true});const field=name=>page.getByLabel(name,{exact:true});
async function enterCode(value){
 const first=page.locator('.auth-code').first();
 await first.evaluate((el,code)=>{const data=new DataTransfer();data.setData('text',code);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));},value);
 assert.equal(await page.locator('.auth-code').evaluateAll(els=>els.map(el=>el.value).join('')),value,'pasted OTP is distributed across all eight boxes');
}
async function assertEmailCodeScreen(){
 assert.equal(await page.locator('.auth-code').count(),8,'eight OTP boxes are rendered for hosted Supabase email OTP');
 assert.equal(await page.locator('.auth-code').first().getAttribute('maxlength'),'8','first box accepts the full pasted code');
 assert.deepEqual(await page.locator('.auth-code').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label'))),Array.from({length:8},(_,i)=>`Digit ${i+1} of 8`),'each box exposes its position out of eight');
 assert.equal(await page.locator('.auth-code-inputs').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),8,'eight boxes use an eight-column grid');
 assert.equal(await button('Resend code').count(),1,'resend label stays stable');
 assert.equal(await page.getByText(/Resend in|Request another code in/).count(),0,'code step has no cooldown countdown text');
}
async function assertAuthScale(label){
 const metrics=await page.evaluate(()=>{
  const card=document.querySelector('.auth-card');
  if(!card)return null;
  const heading=card.querySelector('h2');
  const labels=[...card.querySelectorAll('.auth-form label, .auth-form legend')];
  const inputs=[...card.querySelectorAll('.auth-form input:not([type="radio"])')];
  const buttons=[...card.querySelectorAll('.auth-form .auth-submit, .auth-tabs button, .auth-alternatives .text-button, .auth-bottom .text-button, .auth-code-actions .text-button')];
  const px=element=>element?parseFloat(getComputedStyle(element).fontSize):null;
  const all=[heading,...labels,...inputs,...buttons].filter(Boolean);
  return {
   heading:px(heading),
   labels:labels.map(px),
   inputs:inputs.map(px),
   buttons:buttons.map(px),
   manrope:all.length>0&&all.every(element=>/Manrope/.test(getComputedStyle(element).fontFamily)),
  };
 });
 assert.ok(metrics,`${label}: auth card must render`);
 assert.ok(metrics.heading>=20&&metrics.heading<=22,`${label}: headings stay compact at 20-22px: ${JSON.stringify(metrics)}`);
 assert.ok(metrics.labels.length>0&&metrics.labels.every(size=>size>=13.5&&size<=16),`${label}: labels stay 14-16px: ${JSON.stringify(metrics)}`);
 assert.ok(metrics.inputs.length>0&&metrics.inputs.every(size=>size>=14&&size<=16),`${label}: inputs stay 14-16px: ${JSON.stringify(metrics)}`);
 assert.ok(metrics.buttons.length>0&&metrics.buttons.every(size=>size>=14&&size<=16),`${label}: buttons stay 14-16px: ${JSON.stringify(metrics)}`);
 assert.ok(metrics.manrope,`${label}: auth typography must be Manrope`);
}
async function assertTopbarInset(label){
 await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-top','28px'));
 const layout=await page.evaluate(()=>{
  const topbar=document.querySelector('.topbar');
  if(!topbar)return null;
  const box=topbar.getBoundingClientRect(),style=getComputedStyle(topbar);
  return {top:box.top,height:box.height,paddingTop:parseFloat(style.paddingTop),position:style.position};
 });
 await page.evaluate(()=>document.documentElement.style.removeProperty('--safe-area-inset-top'));
 assert.ok(layout&&Math.abs(layout.top)<=1&&Math.abs(layout.paddingTop-28)<=1&&Math.abs(layout.height-(54+28))<=1,`${label}: top app bar must apply the status-bar safe-area inset exactly once: ${JSON.stringify(layout)}`);
}
await waitForHeading('Welcome back');await page.clock.fastForward(1200);await page.locator('#boot-splash').waitFor({state:'detached'});assert.equal(await field('Password').count(),1);assert.equal(await button('Use email code instead').count(),0);
await assertAuthScale('Login');await assertTopbarInset('Login');
await field('Email address').fill(user.email);await button('Sign up').click();assert.equal(await field('Email address').inputValue(),user.email,'login email is retained when opening sign up');await assertAuthScale('Sign up');await assertTopbarInset('Sign up');await field('Full name').fill('Prefilled test');await field('Password').fill('signup-password');assert.equal(await button('Continue').isDisabled(),false,'prefilled native-valid email enables Continue');await button('Sign in').click();await waitForHeading('Welcome back');
for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}await page.setViewportSize({width:390,height:844});
async function capture(name){if(process.env.CAPTURE_AUTH_DIR){await page.clock.fastForward(400);await page.screenshot({path:path.join(process.env.CAPTURE_AUTH_DIR,name),animations:'disabled'});}}
await capture('auth-login.png');await button('Need help?').click();await page.getByRole('dialog',{name:'Help',exact:true}).waitFor();await page.getByText('Creating an account',{exact:true}).click();await page.getByText('Choose Sign up and enter your name, email address and password.',{exact:false}).waitFor();await page.keyboard.press('Escape');
await field('Email address').fill(user.email);await field('Password').fill('incorrect-password');await button('Sign in').click();await page.getByText('Email or password is incorrect.',{exact:true}).waitFor();assert.equal(await field('Password').inputValue(),'');
await field('Password').fill('correct-password');await button('Sign in').click();await waitForHeading('Check your email');await assertEmailCodeScreen();await assertAuthScale('Login verification');await assertTopbarInset('Login verification');assert.equal(await button('Resend code').isDisabled(),true);assert.equal(otpRequests.at(-1).create_user,false);assert.equal(await heading('Account overview').count(),0);assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))),false);
await enterCode('00000000');await button('Verify').click();await page.getByText('That code expired. Request a new one.',{exact:true}).waitFor();assert.equal(await heading('Account overview').count(),0);
await enterCode('11111111');await button('Verify').click();await page.getByText("That code didn't work. Check and try again.",{exact:true}).waitFor();
const openSettings=async()=>{for(let attempt=0;attempt<10;attempt++){await page.locator('.profile-button').evaluate(button=>button.click());await new Promise(resolve=>setTimeout(resolve,60));if(await heading('Account overview').first().isVisible().catch(()=>false))break;}await waitForHeading('Account overview');assert.equal(await page.locator('.page-heading').count(),0,'Signed-in Settings uses one compact header instead of the outer page heading');await assertTopbarInset('Settings');};
const openAppearance=async()=>{await openSettings();await page.locator('.settings-row').filter({hasText:'Appearance & interaction'}).click();await page.getByRole('heading',{name:'Appearance & interaction',exact:true}).waitFor();assert.equal(await page.locator('.settings-detail-heading').count(),1,'Settings sub-pages use one compact back-arrow header');assert.equal(await button('Back to Settings').count(),1);await assertTopbarInset('Settings sub-page');};
const signOutFromSettings=async()=>{await openSettings();await button('Sign out').click();await page.getByRole('dialog',{name:'Sign out of Project Signal?'}).getByRole('button',{name:'Sign out',exact:true}).click();};
await enterCode('12345678');await capture('auth-code.png');await button('Verify').click();await waitForHeading('Home');assert.equal(await page.evaluate(()=>location.hash),'#home','Successful login lands on Home');assert.equal(await heading('Account overview').count(),0,'Successful login must not land in Settings');assert.equal(await page.locator('.page-heading').count(),0,'Home uses one compact header without a duplicate page heading');assert.equal(await page.locator('.home-header').count(),1,'Home renders its single compact header');await assertTopbarInset('Home');
await openAppearance();await page.getByRole('switch',{name:/Touch feedback/}).uncheck();await page.reload();await waitForHeading('Welcome back');await button('Sign in again').click();await field('Email address').fill(user.email);await field('Password').fill('correct-password');await button('Sign in').click();await waitForHeading('Home');await openAppearance();assert.equal(await page.getByRole('switch',{name:/Touch feedback/}).isChecked(),false);await button('Back to Settings').click();await waitForHeading('Account overview');
await button('Sign out').click();await page.getByRole('dialog',{name:'Sign out of Project Signal?'}).getByRole('button',{name:'Sign out',exact:true}).click();await waitForHeading('Welcome back');const count=otpRequests.length;await field('Email address').fill(user.email);await field('Password').fill('correct-password');await button('Sign in').click();await waitForHeading('Home');assert.equal(otpRequests.length,count,'Known device does not need another email code');await openSettings();
await button('Sign out').click();await page.getByRole('dialog',{name:'Sign out of Project Signal?'}).getByRole('button',{name:'Sign out',exact:true}).click();await page.clock.fastForward(61000);await waitForHeading('Welcome back');trusted.clear();await button('Sign up').click();await field('Email address').fill(user.email);await field('Full name').fill('Test Member');await field('Password').fill('signup-password');assert.equal(await button('Continue').isDisabled(),false,'valid email enables Continue');await field('Email address').fill('invalid-email');assert.equal(await field('Email address').getAttribute('aria-invalid'),'true');await field('Email address').fill('already@example.invalid');for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Sign-up overflow at '+width);}await page.setViewportSize({width:390,height:844});await capture('auth-signup.png');await button('Continue').click();await page.getByText('That email is already registered. Sign in instead.',{exact:true}).waitFor();assert.equal(await button('Continue').isDisabled(),false);await field('Email address').fill(user.email);await button('Continue').click();await waitForHeading('Check your email');await assertEmailCodeScreen();assert.equal(await button('Resend code').isDisabled(),true);assert.equal(signups.at(-1).password,'signup-password');assert.deepEqual(signups.at(-1).data,{display_name:'Test Member'});assert.equal(await heading('Account overview').count(),0);await page.clock.fastForward(61000);assert.equal(await button('Resend code').isDisabled(),false,'resend re-enables after the cooldown');await assertEmailCodeScreen();
await enterCode('12345678');await button('Verify').click();await waitForHeading('Choose your account type');await assertAuthScale('Account setup');await assertTopbarInset('Account setup');assert.equal(await heading('Account overview').count(),0);assert.equal(await page.getByRole('radio',{name:'Regular user'}).isChecked(),true);await page.getByRole('radio',{name:'Student'}).check();await field('Institution (optional)').fill('Test Polytechnic');for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Post-verification onboarding overflow at '+width);}await page.setViewportSize({width:390,height:844});await button('Continue').click();await waitForHeading('Home');assert.equal(passwordRequests.at(-1).password,'signup-password');assert.equal(proofs.at(-1).type,'email');assert.equal(setupRequests.at(-1).p_account_type,'student');assert.equal(setupRequests.at(-1).p_institution_id,null);assert.equal(setupRequests.at(-1).p_institution_name,'Test Polytechnic');
await signOutFromSettings();await page.clock.fastForward(61000);await waitForHeading('Welcome back');profileSetupPending=true;const otpCountBeforeResume=otpRequests.length;await field('Email address').fill(user.email);await field('Password').fill('signup-password');await button('Sign in').click();await waitForHeading('Choose your account type');assert.equal(otpRequests.length,otpCountBeforeResume,'trusted device resumes account setup without another email code');await button('Continue').click();await waitForHeading('Home');assert.equal(setupRequests.at(-1).p_account_type,'regular');
await signOutFromSettings();await page.clock.fastForward(61000);await waitForHeading('Welcome back');await button('Forgot password?').click();await waitForHeading('Reset password');await assertAuthScale('Forgot password');await assertTopbarInset('Forgot password');await field('Email address').fill(user.email);await button('Send reset code').click();await waitForHeading('Check your email');await assertEmailCodeScreen();await assertAuthScale('Password reset code');await assertTopbarInset('Password reset code');assert.equal(await button('Resend code').isDisabled(),true);assert.equal(await field('New password').count(),0);await enterCode('12345678');await button('Verify').click();await waitForHeading('Set a new password');await assertAuthScale('Set new password');await assertTopbarInset('Set new password');assert.equal(proofs.at(-1).type,'recovery');assert.equal(await heading('Account overview').count(),0);
await field('New password').fill('updated-password');await field('Confirm password').fill('different-password');await button('Save password').click();await page.getByText('Passwords do not match.',{exact:true}).waitFor();assert.equal(updates,0);await field('Confirm password').fill('updated-password');await button('Save password').click();await page.getByText('Password could not be saved. Check the requirements and try again.',{exact:true}).waitFor();failUpdate=false;await button('Save password').click();await waitForHeading('Welcome back');assert.equal(updates,2);await page.getByText('Password saved. Log in with your new password.',{exact:true}).waitFor();assert.equal(await heading('Account overview').count(),0);
await page.clock.fastForward(61000);const otpCountBeforeRecoveryLogin=otpRequests.length;await field('Password').fill('updated-password');await button('Sign in').click();await waitForHeading('Check your email');assert.equal(otpRequests.length,otpCountBeforeRecoveryLogin+1,'Recovery invalidates remembered device trust');
await page.reload();await waitForHeading('Welcome back');assert.equal(await field('Password').inputValue(),'');await button('Forgot password?').click();assert.equal(await button('Send reset code').isDisabled(),true);await button('Back to log in').click();
denyDevice=true;await field('Email address').fill(user.email);await field('Password').fill('updated-password');await button('Sign in').click();await page.getByText('Device verification is unavailable. Please try again.',{exact:true}).waitFor();assert.equal(await heading('Account overview').count(),0);
await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.auth-step').evaluate(e=>getComputedStyle(e).animationName),'none');await button('Browse first').click();await page.getByRole('navigation',{name:'Mobile navigation'}).waitFor();assert.deepEqual(errors,[]);
console.log('Auth browser checks passed: regular/student signup, optional institution entry, email confirmation, password login, unknown-device OTP, remembered device, backend failure denial, recovery, password retry, resend persistence, Help, reduced motion and 320-1440px layouts. Backend responses are fixtures.');
}finally{await browser.close();}
