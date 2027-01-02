import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const backendUrl=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
(async()=>{
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true,permissions:['geolocation'],geolocation:{latitude:6.6018,longitude:3.3515}});
const user={id:'10000000-0000-4000-8000-000000000001',email:'test@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
const token=[Buffer.from('{"alg":"HS256"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer',user};
let contact={email_for_contact:null,phone_for_contact:null},writes=0,otpRequests=0,passwordChecks=0,passwordUpdates=0,securityCodes=0;
let payoutBalance=20000,payoutRequests=0,uploadedPhoto=false,lastProfileSave=null,failProfileSave=false,brokenPhoto=false;const photoId='70000000-0000-4000-8000-000000000041';const photoUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';let savedProfile={userId:user.id,displayName:'Test Member',username:'test_member',bio:'Original bio',schoolAttended:'Original College',relationshipStatus:'single',city:'Ikeja',stateName:'Lagos',country:'Nigeria',visibility:{bio:'public'},locationPermission:false,hasPhoto:false};
let releaseModules;const moduleGate=new Promise(resolve=>releaseModules=resolve);
await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
await context.route('https://localhost/**',async route=>{let p=new URL(route.request().url()).pathname;if(p.endsWith('.js'))await moduleGate;await route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
await context.route(`${backendUrl}/**`,async route=>{
 const req=route.request(),url=new URL(req.url());let body={};try{body=req.postData()?JSON.parse(req.postData()):{};}catch{}let data={},status=200;
 if(url.pathname.endsWith('/device-access'))data={verified:true};
 else if(url.pathname.endsWith('/token')){passwordChecks++;if(body.password==='wrong-current'){status=400;data={msg:'Invalid credentials',error_code:'invalid_credentials'};}else data=session;}
 else if(url.pathname.endsWith('/user')){if(req.method()==='PUT'){passwordUpdates++;assert.equal(body.current_password,'correct-password');assert.equal(body.password,'replacement-password');if(!body.nonce){status=400;data={msg:'Reauthentication needed',error_code:'reauthentication_needed'};}else{assert.equal(body.nonce,'654321');data=user;}}else data=user;}
 else if(url.pathname.endsWith('/factors'))data=[];
 else if(url.pathname.endsWith('/reauthenticate')){securityCodes++;data={};}
 else if(url.pathname.endsWith('/otp')){otpRequests++;data={};}
 else if(url.pathname.endsWith('/rest/v1/profiles')&&req.method()==='PATCH'){data={id:user.id};}
  else if(url.pathname.endsWith('/rest/v1/profiles')&&url.searchParams.get('select')==='display_name'){data={display_name:'Test Member'};}
  else if(url.pathname.endsWith('/private_contact_details')){if(req.method()==='POST'){writes++;assert.equal(body.user_id,user.id);assert.equal(body.email_for_contact,null);assert.equal(body.phone_for_contact,'+234 801 234 5678');assert.equal(body.phone,undefined);contact=body;}data=contact;}
 else if(url.pathname.endsWith('/payout_destinations'))data=[{id:'70000000-0000-4000-8000-000000000001',provider_ref:'fixture-destination',masked_label:'Test bank ••1234'}];
 else if(url.pathname.endsWith('/messaging-api')){if(body.action==='reserve_media'){assert.equal(body.purpose,'profile');data={data:{id:photoId,path:`${user.id}/${photoId}`,token:'signed-upload-fixture'}};}else if(body.action==='complete_media'){assert.equal(body.id,photoId);data={data:{saved:true}};}else data={data:{}};}
 else if(url.pathname.includes('/storage/v1/')){uploadedPhoto=true;data={Key:`app-photos/${user.id}/${photoId}`,Id:photoId};}
 else if(url.pathname.endsWith('/product-api')){switch(body.action){case 'get_account_access':data={data:{roles:['requester'],aal:'aal1'}};break;case 'get_my_age_status':data={data:{adultVerified:true,accountType:'individual',ageStatus:'adult',studentVerified:false,sellingAllowed:true}};break;case 'get_student_verification':data={data:null};break;case 'get_profile_details':data={data:savedProfile};break;case 'get_profile_photo':data={data:{url:uploadedPhoto?(brokenPhoto?'data:image/png;base64,AAAA':photoUrl):null}};break;case 'save_profile_details':if(failProfileSave){status=400;data={error:'This action is unavailable. Check permissions, membership, attachment and conversation status.'};break;}lastProfileSave=body;savedProfile={...savedProfile,username:body.username,bio:body.bio,schoolAttended:body.schoolAttended,relationshipStatus:body.relationshipStatus,city:body.city,stateName:body.stateName,country:body.country,visibility:body.visibility,locationPermission:body.locationPermission};data={data:savedProfile};break;case 'save_profile_photo':data={data:{saved:true,hasPhoto:true}};break;case 'get_reward_balance':data={data:{ledger_kobo:20000,reserved_kobo:20000-payoutBalance,available_kobo:payoutBalance}};break;case 'get_billing_status':data={data:{tier:'free',status:'none',starts_at:null,ends_at:null}};break;case 'get_product_review_queue':status=403;data={error:'Staff role required'};break;case 'request_payout':assert.equal(body.amountNaira,'100');assert.equal(body.destinationRef,'fixture-destination');payoutRequests++;payoutBalance-=10000;data={data:{id:'payout-fixture',status:'requested'}};break;default:data={data:[]};}}
 else if(url.pathname.endsWith('/kyc-api'))data={data:[]};
 else if(url.pathname.endsWith('/public-feed'))data={data:[]};
 else if(url.pathname.endsWith('/rest/v1/profiles')&&url.searchParams.get('select')==='account_setup_completed')data={account_setup_completed:true};
 else if(url.pathname.includes('/rest/v1/'))data=[];
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('https://localhost/#account',{waitUntil:'commit'});await page.locator('#boot-splash').waitFor();
assert.equal(await page.locator('.boot-track').count(),1);assert.equal(await page.locator('#root').getAttribute('inert'),'');
await page.waitForTimeout(850);
await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.boot-track span').evaluate(e=>getComputedStyle(e).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
if(process.env.SPLASH_SCREENSHOT)await page.screenshot({path:process.env.SPLASH_SCREENSHOT});
releaseModules();await page.locator('#boot-splash').waitFor({state:'detached'});assert.equal(await page.locator('#root').getAttribute('inert'),null);
await page.getByLabel('Email address',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('correct-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('heading',{name:'Home',exact:true}).waitFor();assert.equal(await page.evaluate(()=>location.hash),'#home','Successful login lands on Home');assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0,'Successful login must not land in Settings');
for(let attempt=0;attempt<10;attempt++){await page.locator('.profile-button').evaluate(button=>button.click());await page.waitForTimeout(60);if(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).first().isVisible().catch(()=>false))break;}await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
assert.deepEqual(await page.locator('.settings-group-heading h2').allTextContents(),['Account','Preferences','Audience & visibility','Payments & rewards','Your information','About & Legal']);
await page.locator('.profile-button > span').waitFor();assert.equal(await page.locator('.profile-button img').count(),0,'The top bar shows initials while no profile photo exists');
assert.equal(await page.getByText('Unavailable',{exact:true}).count(),0,'Settings rows must not show raw unavailable values');assert.equal(await page.getByText('Not linked yet',{exact:true}).count(),1,'Unconfigured legal links are honestly labelled');
assert.equal(await page.locator('.settings-plan-badge').count(),0,'A free plan must never show a Premium badge');
assert.equal(await page.locator('.settings-row-icon').count(),15,'Every grouped settings row and legal info row has a left outline icon');
const settingsAlignment=await page.evaluate(()=>{
 const rows=[...document.querySelectorAll('.settings-row, .settings-readonly-row')];
 const icons=rows.map(row=>row.querySelector('.settings-row-icon'));
 const copies=rows.map(row=>row.querySelector('.settings-row-copy'));
 const iconXs=icons.map(icon=>icon?Math.round(icon.getBoundingClientRect().left):-1);
 const copyXs=copies.map(copy=>copy?Math.round(copy.getBoundingClientRect().left):-1);
 return {
  count:rows.length,
  allHaveIcons:icons.every(Boolean),
  allHaveCopy:copies.every(Boolean),
  uniformIcons:iconXs.length>0&&iconXs.every(x=>Math.abs(x-iconXs[0])<=1),
  uniformCopy:copyXs.length>0&&copyXs.every(x=>Math.abs(x-copyXs[0])<=1),
  minHeight:Math.min(...rows.map(row=>row.getBoundingClientRect().height)),
 };
});
assert.ok(settingsAlignment.count===15&&settingsAlignment.allHaveIcons&&settingsAlignment.allHaveCopy&&settingsAlignment.uniformIcons&&settingsAlignment.uniformCopy&&settingsAlignment.minHeight>=48,`Every settings row must align its icon column and copy stack on the same left edge: ${JSON.stringify(settingsAlignment)}`);
assert.equal(await page.locator('.settings-row').filter({hasText:'Privacy & controls'}).count(),1,'Settings shows one merged privacy control row');
assert.equal(await page.locator('.settings-row').filter({hasText:'Privacy Policy'}).count(),1,'Settings shows one interactive Privacy Policy row');
assert.equal(await page.getByText('Privacy & account controls',{exact:false}).count(),0,'The duplicate privacy row label is gone');
assert.equal(await page.locator('.settings-row').filter({hasText:'Contact & account data'}).count(),0,'Contact settings are merged into Privacy & controls');
assert.ok(!/visibility/i.test(await page.locator('.settings-row').filter({hasText:'Edit profile'}).innerText()),'Edit profile no longer advertises visibility controls');
await page.getByRole('button',{name:'Search settings',exact:true}).click();await page.getByLabel('Search settings',{exact:true}).fill('zzz-no-match');await page.getByText('No matching settings.',{exact:true}).waitFor();await page.getByLabel('Search settings',{exact:true}).fill('billing');assert.equal(await page.locator('.settings-row').filter({hasText:'Plan & Billing'}).count(),1,'Search keeps the matching row');assert.equal(await page.locator('.settings-row').filter({hasText:'Edit profile'}).count(),0,'Search hides non-matching rows');await page.getByRole('button',{name:'Close settings search',exact:true}).click();
// Audit every interactive Settings row: exact destination, contextual back,
// on-screen Back and system Back must all return to the Settings home.
const rowByTitle=title=>page.locator('.settings-row').filter({has:page.locator('.settings-row-title strong').filter({hasText:new RegExp('^'+title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')})});
const settingsHome=()=>page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
const detailHeading=page.locator('.settings-detail-heading h2');
const settingsAudit=[
 ['Edit profile','Edit profile'],
 ['Change password','Change password'],
 ['Verification','Verification'],
 ['Security','Security'],
 ['Notifications','Notifications'],
 ['Appearance & interaction','Appearance & interaction'],
 ['Profile visibility','Profile visibility'],
 ['Plan & Billing','Plan & Billing'],
 ['Early Access','Early Access'],
 ['Privacy & controls','Privacy & controls'],
 ['Community standards','Trust & safety'],
 ['About Project Goke','About Project Goke'],
 ['Privacy Policy','Privacy Policy'],
];
assert.equal(await page.locator('.settings-row').count(),13,'Settings exposes exactly thirteen interactive rows for the routing audit');
for(const [rowTitle,expectedHeading] of settingsAudit){
 const row=rowByTitle(rowTitle);
 assert.equal(await row.count(),1,`Settings row must exist for ${rowTitle}`);
 await row.click();
 await detailHeading.waitFor({state:'visible'});
 assert.equal(await detailHeading.textContent(),expectedHeading,`${rowTitle} opens ${expectedHeading}`);
 assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0,`${rowTitle} leaves the Settings home`);
 assert.equal(await page.locator('.settings-detail-heading').count(),1,`${rowTitle} uses one compact detail header`);
 const back=page.getByRole('button',{name:'Back to Settings',exact:true});
 assert.equal(await back.count(),1,`${rowTitle} shows the Settings back control`);
 assert.equal(await back.getAttribute('aria-label'),'Back to Settings');
 await back.click();
 await settingsHome();
 assert.equal(await page.locator('.settings-detail-heading').count(),0,`On-screen Back from ${rowTitle} returns to Settings`);
 await rowByTitle(rowTitle).click();
 await detailHeading.waitFor({state:'visible'});
 assert.equal(await detailHeading.textContent(),expectedHeading,`${rowTitle} reopens ${expectedHeading}`);
 await page.goBack();
 await settingsHome();
 assert.equal(await page.locator('.settings-detail-heading').count(),0,`System Back from ${rowTitle} returns to Settings`);
}
// About and Privacy Policy detail views carry the exact brand meaning in compact cards.
const brandMotto='Awaken. Arise. Impact.';
const brandAim='To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.';
const brandMeaning='Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.';
await rowByTitle('About Project Goke').click();
await detailHeading.waitFor({state:'visible'});
assert.equal(await detailHeading.textContent(),'About Project Goke');
assert.equal(await page.locator('.settings-detail-card').count(),1,'About uses one compact card');
assert.deepEqual(await page.locator('.settings-detail-card h3').allTextContents(),['Project Goke','Our name','Our aim'],'About groups the motto, name and aim');
const aboutText=await page.locator('.settings-detail-card').innerText();
assert.ok(aboutText.includes(brandMotto)&&aboutText.includes(brandMeaning)&&aboutText.includes(brandAim),'About shows the exact motto, Yoruba meaning and aim');
assert.equal(await page.locator('.trust-banner,.privacy-hero,.settings-promo-card').count(),0,'About must not show oversized promo cards');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();
await settingsHome();
await rowByTitle('Privacy Policy').click();
await detailHeading.waitFor({state:'visible'});
assert.equal(await detailHeading.textContent(),'Privacy Policy');
assert.equal(await page.locator('.settings-detail-card').count(),1,'Privacy Policy uses one compact summary card');
const privacyText=await page.locator('.settings-detail-card').innerText();
assert.ok(privacyText.includes(brandMeaning)&&privacyText.includes(brandMotto)&&privacyText.includes('Information we use')&&privacyText.includes('Your choices')&&privacyText.includes('This plain-language summary explains how Project Goke handles your information and the choices you have.')&&privacyText.includes('Only you and the intended recipient can see your private messages. Verification documents are private and seen only by our review team.'),'Privacy Policy keeps the Project Goke meaning and plain-language summary');
for(const retired of ['not the final legal policy','while the app is in development','access-controlled','end-to-end encrypted'])assert.equal(privacyText.includes(retired),false,`Privacy Policy must not use technical wording: ${retired}`);
const privacyFraming=await page.evaluate(()=>{const topbar=document.querySelector('.topbar'),heading=document.querySelector('.settings-detail-heading'),title=document.querySelector('.settings-detail-card h3');const topbarBox=topbar.getBoundingClientRect(),headingBox=heading.getBoundingClientRect(),titleBox=title.getBoundingClientRect();return{scrollY,topbarBottom:topbarBox.bottom,headingBottom:headingBox.bottom,titleTop:titleBox.top};});
assert.equal(privacyFraming.scrollY,0,'Opening Privacy Policy starts at the top of the page');
assert.ok(privacyFraming.titleTop>=privacyFraming.headingBottom&&privacyFraming.titleTop>=privacyFraming.topbarBottom,`Privacy Policy title must not clip under the sticky heading: ${JSON.stringify(privacyFraming)}`);
assert.equal(await page.locator('.settings-detail-card .settings-link-row').count(),0,'Unconfigured external privacy link is hidden');
assert.equal(privacyText.includes('Full privacy policy'),false,'Unconfigured external privacy link is not advertised');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();
await settingsHome();
// Leaving Settings while a detail is open must not resurrect that stale view.
await rowByTitle('Security').click();
await detailHeading.waitFor({state:'visible'});
assert.equal(await detailHeading.textContent(),'Security');
await page.getByRole('button',{name:'Project Goke home',exact:true}).click();
await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
await page.locator('.profile-button').click();
await settingsHome();
assert.equal(await page.locator('.settings-detail-heading').count(),0,'Reopening Settings after leaving a detail resets to the Settings home');
assert.equal(await rowByTitle('Security').count(),1,'Reopening Settings shows the row list again');
// Malformed history state must fall back safely instead of rendering an unknown view.
await page.evaluate(()=>{const state={screen:'account',accountRoute:{view:'not-a-settings-view',origin:'communities'}};history.replaceState(state,'','#account');dispatchEvent(new PopStateEvent('popstate',{state}));});
await settingsHome();
assert.equal(await page.locator('.settings-detail-heading').count(),0,'Unknown account views fall back to the Settings home');
await page.evaluate(()=>{const state={screen:'account',accountRoute:{view:'security',origin:'unknown-origin'}};history.replaceState(state,'','#account');dispatchEvent(new PopStateEvent('popstate',{state}));});
await detailHeading.waitFor({state:'visible'});
assert.equal(await detailHeading.textContent(),'Security');
assert.equal(await page.getByRole('button',{name:'Back to Settings',exact:true}).count(),1,'Unknown origins fall back to the Settings back label');
await page.evaluate(()=>{const state={screen:'account',accountRoute:{view:'home',origin:'settings'}};history.replaceState(state,'','#account');dispatchEvent(new PopStateEvent('popstate',{state}));});
await settingsHome();
await page.locator('.settings-row').filter({hasText:'Community standards'}).click();await page.getByRole('heading',{name:'Trust & safety',exact:true}).waitFor();
assert.equal(await page.locator('.settings-detail-heading').count(),1,'Trust & safety opens with the standard compact sub-page header');assert.equal(await page.getByRole('button',{name:'Back to Settings',exact:true}).count(),1);
assert.equal(await page.locator('.trust-banner,.privacy-hero,.settings-promo-card').count(),0,'Trust & safety no longer shows a giant promo card');
assert.equal(await page.locator('.settings-detail-card').count(),1,'Trust & safety content is grouped in one compact card');
assert.deepEqual(await page.locator('.settings-detail-card h3').allTextContents(),['Community standards','Report concerns','Safety guidance','Reviews and appeals'],'Trust & safety keeps the compact guidance sections');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Notifications'}).click();await page.getByRole('heading',{name:'Notifications',exact:true}).waitFor();await page.locator('.page-heading').waitFor({state:'detached'});assert.equal(await page.locator('.settings-detail-heading').count(),1);assert.equal(await page.getByRole('button',{name:'Back to Settings',exact:true}).count(),1);
assert.equal(await page.locator('.settings-notification-controls button[role="switch"]').count(),4);assert.equal(await page.locator('.settings-notification-controls button[role="switch"]:disabled').count(),4);
await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-top','28px'));
const safeLayout=await page.evaluate(()=>{
 const topbar=document.querySelector('.topbar'),heading=document.querySelector('.settings-detail-heading');
 if(!topbar||!heading)return null;
 const topbarBox=topbar.getBoundingClientRect(),headingBox=heading.getBoundingClientRect();
 const topbarStyle=getComputedStyle(topbar),headingStyle=getComputedStyle(heading);
 return {topbarPaddingTop:parseFloat(topbarStyle.paddingTop),topbarHeight:topbarBox.height,headingPosition:headingStyle.position,headingTop:parseFloat(headingStyle.top),headingInset:headingBox.top-topbarBox.bottom};
});
assert.ok(safeLayout&&Math.abs(safeLayout.topbarPaddingTop-28)<=1&&Math.abs(safeLayout.topbarHeight-(54+28))<=1&&safeLayout.headingPosition==='sticky'&&Math.abs(safeLayout.headingTop-safeLayout.topbarHeight)<=1&&safeLayout.headingInset>=-1,`Settings sub-page must apply the top safe-area inset exactly once: ${JSON.stringify(safeLayout)}`);
await page.evaluate(()=>document.documentElement.style.removeProperty('--safe-area-inset-top'));
await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','20px'));
const navPad=await page.evaluate(()=>{const nav=document.querySelector('.mobile-nav');return nav?parseFloat(getComputedStyle(nav).paddingBottom):0;});
assert.ok(navPad>=25.5,`Bottom navigation must respect the injected bottom safe-area inset: ${navPad}`);
await page.evaluate(()=>document.documentElement.style.removeProperty('--safe-area-inset-bottom'));
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Edit profile'}).click();await page.getByLabel('Full name',{exact:true}).waitFor();
const profileText=await page.locator('.profile-editor').innerText();for(const retired of ['Retry','Choose a photo destination.','Upload photo','Display name'])assert.equal(profileText.includes(retired),false,`Retired profile copy must not appear: ${retired}`);
await page.locator('.profile-editor-avatar').getByText('TE',{exact:true}).waitFor();assert.equal(await page.locator('.profile-editor-avatar img').count(),0,'Initials fallback is shown before a profile photo is uploaded');
await page.locator('.profile-editor-file').getByText('Change photo',{exact:true}).waitFor();
await page.locator('input[type="file"]').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from(photoUrl.split(',')[1],'base64')});
await page.getByText('Profile photo saved.',{exact:true}).waitFor();await page.locator('.profile-editor-avatar img').waitFor();assert.equal(uploadedPhoto,true,'Profile photo uses the private signed upload flow');
await page.locator('.profile-button img.profile-avatar-img').waitFor({timeout:8000});assert.equal(await page.locator('.profile-button > span').count(),0,'The top bar avatar prefers the uploaded profile photo over initials');
assert.equal(await page.locator('#profile-username').inputValue(),'test_member');assert.equal(await page.locator('#profile-bio').inputValue(),'Original bio');
assert.equal(await page.locator('.profile-editor-bio-preview .expandable-bio-text').textContent(),'Original bio','Edit profile previews the current bio');
assert.equal(await page.locator('.profile-editor-bio-preview').getByRole('button',{name:'Read more',exact:true}).count(),0,'Short bios do not show a Read more toggle');
const longBio='I build and repair computers for students and small businesses around Yaba and Surulere. I also share practical setup tips, honest pricing and same-day support for urgent work across Lagos.';
await page.locator('#profile-bio').fill(longBio);
const bioPreview=page.locator('.profile-editor-bio-preview');
const previewMore=bioPreview.getByRole('button',{name:'Read more',exact:true});
await previewMore.waitFor();
const previewClamp=await bioPreview.locator('.expandable-bio-text').evaluate(node=>({text:node.textContent,clamped:getComputedStyle(node).webkitLineClamp,overflow:node.scrollHeight>node.clientHeight+1,lines:Math.round(node.clientHeight/parseFloat(getComputedStyle(node).lineHeight))}));
assert.ok(previewClamp.text===longBio&&previewClamp.clamped==='3'&&previewClamp.overflow&&previewClamp.lines===3,`Edit profile preview clamps long bios to three lines: ${JSON.stringify(previewClamp)}`);
await previewMore.click();
await bioPreview.getByRole('button',{name:'Show less',exact:true}).waitFor();
assert.equal(await bioPreview.locator('.expandable-bio-text').evaluate(node=>node.scrollHeight<=node.clientHeight+1),true,'Read more expands the bio preview');
await bioPreview.getByRole('button',{name:'Show less',exact:true}).click();
await bioPreview.getByRole('button',{name:'Read more',exact:true}).waitFor();
await page.locator('#profile-bio').fill('Updated fixture bio');
await page.waitForFunction(()=>document.querySelector('.profile-editor-bio-preview .expandable-bio-text')?.textContent==='Updated fixture bio');
assert.equal(await bioPreview.getByRole('button',{name:'Read more',exact:true}).count(),0,'Shortening the bio removes the Read more toggle');
assert.equal(await page.locator('#profile-school').inputValue(),'Original College');assert.equal(await page.locator('#profile-relationship').inputValue(),'single');assert.equal(await page.locator('#profile-city').inputValue(),'Ikeja');assert.equal(await page.locator('#profile-state').inputValue(),'Lagos');assert.equal(await page.locator('#profile-country').inputValue(),'Nigeria');
assert.equal(await page.locator('.profile-visibility').count(),0,'Edit profile no longer contains visibility controls');
assert.equal(await page.getByText('Who can see these details?',{exact:false}).count(),0,'Visibility choices live on their own sub-page');
const visibilityLayout=()=>page.evaluate(()=>{
 const card=document.querySelector('.profile-visibility');
 const rows=[...document.querySelectorAll('.profile-visibility-row')];
 const cardBox=card?.getBoundingClientRect();
 return {
  cardCount:document.querySelectorAll('.profile-visibility').length,
  rowCount:rows.length,
  cardFits:Boolean(cardBox)&&cardBox.left>=-1&&cardBox.right<=innerWidth+1,
  rowsHorizontal:rows.every(row=>{
   const label=row.querySelector('label'),select=row.querySelector('select');
   if(!label||!select)return false;
   const lb=label.getBoundingClientRect(),sb=select.getBoundingClientRect(),rb=row.getBoundingClientRect();
   return lb.left>=rb.left-1&&lb.right<=sb.left+1&&sb.right<=rb.right+1;
  }),
  compactSelects:rows.length>0&&rows.every(row=>{
   const selectBox=row.querySelector('select').getBoundingClientRect(),rowBox=row.getBoundingClientRect();
   return selectBox.width<=rowBox.width*0.6&&selectBox.height>=48;
  }),
  touchTargets:rows.length>0&&rows.every(row=>{
   const rowBox=row.getBoundingClientRect(),selectBox=row.querySelector('select').getBoundingClientRect();
   return rowBox.height>=48&&selectBox.height>=48;
  }),
  uniformSelects:rows.length>0&&rows.every(row=>Math.abs(row.querySelector('select').getBoundingClientRect().height-rows[0].querySelector('select').getBoundingClientRect().height)<=1),
  dividers:rows.slice(1).every(row=>parseFloat(getComputedStyle(row).borderTopWidth)>0),
  labelSize:rows[0]?parseFloat(getComputedStyle(rows[0].querySelector('label')).fontSize):0,
  title:document.querySelector('.profile-visibility-title')?.textContent??'',
 };
});
const locationSwitch=page.getByRole('switch',{name:'Allow Project Goke to use your location',exact:true});
const locationEnabledCopy='Location enabled. Your public profile shows city or area only.';
const locationDeniedCopy='Location is off. You can still enter your city manually.';
await context.clearPermissions();
await locationSwitch.click();
await page.getByText(locationDeniedCopy,{exact:true}).waitFor();
assert.equal(await locationSwitch.getAttribute('aria-checked'),'false');
assert.equal(await page.locator('.profile-editor-feedback').count(),1,'Location denial renders one feedback message');
assert.equal(await page.locator('.profile-editor-feedback.error').count(),1);
assert.equal(await page.locator('.profile-editor-feedback.success').count(),0);
assert.equal(await page.getByText(locationEnabledCopy,{exact:true}).count(),0,'Stale success copy must be cleared on denial');
await context.grantPermissions(['geolocation'],{origin:'https://localhost'});
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
await page.getByText(locationEnabledCopy,{exact:true}).waitFor();
await page.waitForFunction(()=>document.querySelector('[role="switch"][aria-label="Allow Project Goke to use your location"]')?.getAttribute('aria-checked')==='true');
assert.equal(await locationSwitch.getAttribute('aria-checked'),'true');
assert.equal(await page.locator('.profile-editor-feedback').count(),1,'Granting permission replaces the error with one confirmation');
assert.equal(await page.locator('.profile-editor-feedback.error').count(),0,'Prior location denial error must clear on grant');
assert.equal(await page.locator('.profile-editor-feedback.success').count(),1);
assert.equal(await page.getByText(locationDeniedCopy,{exact:true}).count(),0);
await context.clearPermissions();
await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
await page.getByText(locationDeniedCopy,{exact:true}).waitFor();
await page.waitForFunction(()=>document.querySelector('[role="switch"][aria-label="Allow Project Goke to use your location"]')?.getAttribute('aria-checked')==='false');
assert.equal(await locationSwitch.getAttribute('aria-checked'),'false','Revoking permission in system settings resets the toggle');
assert.equal(await page.locator('.profile-editor-feedback').count(),1);
assert.equal(await page.locator('.profile-editor-feedback.error').count(),1);
assert.equal(await page.getByText(locationEnabledCopy,{exact:true}).count(),0,'Stale location success must clear after revocation');
await context.grantPermissions(['geolocation'],{origin:'https://localhost'});
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
await page.getByText(locationEnabledCopy,{exact:true}).waitFor();
await page.waitForFunction(()=>document.querySelector('[role="switch"][aria-label="Allow Project Goke to use your location"]')?.getAttribute('aria-checked')==='true');
assert.equal(await page.locator('.profile-editor-feedback').count(),1);
assert.equal(await page.locator('.profile-editor-feedback.error').count(),0);
assert.equal(await page.locator('.profile-editor-feedback.success').count(),1);
await page.getByText('Your exact location stays private. Your profile only shows your city or area.',{exact:true}).waitFor();
await page.locator('#profile-display-name').fill('Updated Test Member');await page.locator('#profile-username').fill('updated_member');await page.locator('#profile-school').fill('Updated College');await page.locator('#profile-relationship').selectOption('in_a_relationship');await page.locator('#profile-city').fill('Ikeja');await page.locator('#profile-state').fill('Lagos');await page.locator('#profile-country').fill('Nigeria');
assert.equal(await locationSwitch.getAttribute('aria-checked'),'true');
await page.getByText(locationEnabledCopy,{exact:true}).waitFor();
await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByText('Profile saved.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Retry',exact:true}).count(),0,'Edit Profile must not show a floating retry control');
assert.equal(lastProfileSave.displayName,'Updated Test Member');assert.equal(lastProfileSave.username,'updated_member');assert.equal(lastProfileSave.bio,'Updated fixture bio');assert.equal(lastProfileSave.relationshipStatus,'in_a_relationship');assert.equal(lastProfileSave.visibility.bio,'public','Saving Edit profile preserves the stored visibility choices');assert.equal(lastProfileSave.locationPermission,true);assert.equal(lastProfileSave.latitude,6.6018);assert.equal(lastProfileSave.longitude,3.3515);
for(const width of [320,360,390,412,1440]){
 await page.setViewportSize({width,height:900});
 const layout=await page.evaluate(()=>{
  const form=document.querySelector('.profile-editor-form');
  const offenders=[...document.querySelectorAll('.profile-editor-form, .profile-editor-field, .profile-location-row, .profile-visibility-row, .profile-editor-save')]
   .filter(element=>element.getBoundingClientRect().right>innerWidth+1||element.getBoundingClientRect().left<-1)
   .map(element=>element.className);
  const labelsAbove=[...document.querySelectorAll('.profile-editor-field')].every(field=>{
   const label=field.querySelector('label'),input=field.querySelector('input,select,textarea');
   return !label||!input||label.getBoundingClientRect().bottom<=input.getBoundingClientRect().top+1;
  });
  return {
   documentFits:document.documentElement.scrollWidth<=innerWidth,
   bodyFits:document.body.scrollWidth<=innerWidth,
   formFits:Boolean(form)&&form.getBoundingClientRect().right<=innerWidth+1&&form.getBoundingClientRect().left>=-1,
   offenders,labelsAbove,
  };
 });
 assert.ok(layout.documentFits&&layout.bodyFits&&layout.formFits&&layout.offenders.length===0&&layout.labelsAbove,`Profile editor layout break at ${width}px: ${JSON.stringify(layout)}`);
}
await page.setViewportSize({width:390,height:844});
failProfileSave=true;
await page.getByRole('button',{name:'Save changes',exact:true}).click();
await page.getByText("Couldn't save your changes. Try again.",{exact:true}).waitFor();
assert.equal(await page.locator('.profile-editor-feedback').count(),1,'A failed save shows one feedback banner');
assert.equal(await page.locator('.profile-editor-feedback.error').count(),1);
assert.equal(await page.locator('.profile-editor-feedback.success').count(),0,'Stale success feedback clears when a new save starts');
assert.equal(await page.getByText('This action is unavailable. Check permissions, membership, attachment and conversation status.',{exact:false}).count(),0,'Raw backend error text must never reach the screen');
failProfileSave=false;
brokenPhoto=true;
await page.evaluate(()=>window.dispatchEvent(new Event('signal:profile-photo-updated')));
for(let attempt=0;attempt<40;attempt++){await page.waitForTimeout(50);if(await page.locator('.profile-button img').count()===0)break;}
assert.equal(await page.locator('.profile-button img').count(),0,'A broken avatar photo falls back to initials in the top bar');
assert.equal(await page.locator('.profile-button > span').count(),1,'Initials remain visible when the avatar photo cannot load');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Edit profile'}).click();
await page.locator('.profile-editor-avatar').getByText('TE',{exact:true}).waitFor();
assert.equal(await page.locator('.profile-editor-avatar img').count(),0,'A broken photo falls back to initials instead of a broken image');
assert.equal(await page.locator('.profile-editor-avatar img[alt]:not([alt=""])').count(),0,'Profile photo fallback never exposes broken-image alt text');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Profile visibility'}).click();await page.getByRole('heading',{name:'Profile visibility',exact:true}).waitFor();
assert.equal(await page.locator('.page-heading').count(),0,'Profile visibility opens as a Settings sub-page');
// The sub-page heading is synchronous but the rows render after the profile
// details load, so wait for the first row before asserting the exact labels.
await page.locator('.profile-visibility-row').first().waitFor();
assert.deepEqual(await page.locator('.profile-visibility-row label').allTextContents(),['About','School attended','Relationship status','City / Area','State','Profile photo']);
assert.deepEqual(await page.locator('.profile-visibility select').first().locator('option').allTextContents(),['Public','Community','Only me']);
assert.equal(await page.locator('.profile-visibility select').count(),6,'Every profile visibility field has its own select');
const compactVisibility=await visibilityLayout();
assert.ok(compactVisibility.cardCount===1&&compactVisibility.title==='Who can see these details?'&&compactVisibility.cardFits&&compactVisibility.rowsHorizontal&&compactVisibility.compactSelects&&compactVisibility.touchTargets&&compactVisibility.uniformSelects&&compactVisibility.dividers&&compactVisibility.labelSize>=13&&compactVisibility.labelSize<=14,`Profile visibility rows must be compact 48dp horizontal controls inside one card: ${JSON.stringify(compactVisibility)}`);
for(const width of [320,360,390,1440]){await page.setViewportSize({width,height:900});const compact=await visibilityLayout();assert.ok(compact.cardFits&&compact.rowsHorizontal&&compact.compactSelects&&compact.touchTargets&&compact.uniformSelects,`Profile visibility layout break at ${width}px: ${JSON.stringify(compact)}`);}
await page.setViewportSize({width:390,height:844});
await page.locator('#profile-visibility-bio').selectOption('only_me');await page.getByRole('button',{name:'Save visibility',exact:true}).click();await page.getByText('Visibility saved.',{exact:true}).waitFor();
assert.equal(lastProfileSave.visibility.bio,'only_me');assert.equal(lastProfileSave.displayName,'Test Member','Saving visibility preserves the stored profile details');assert.equal(lastProfileSave.username,'updated_member');assert.equal(lastProfileSave.locationPermission,true);
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Privacy & controls'}).click();await page.getByRole('heading',{name:'Privacy & controls',exact:true}).waitFor();
assert.equal(await page.locator('.settings-detail-heading').count(),1,'The merged privacy sub-page has one heading');assert.equal(await page.locator('.settings-detail-page h2').count(),1,'The merged privacy sub-page repeats no heading');
await page.getByRole('heading',{name:'Personal contact details',exact:true}).waitFor();await page.getByRole('heading',{name:'Contact sharing',exact:true}).waitFor();await page.getByRole('heading',{name:'Submit a privacy request',exact:true}).waitFor();
await page.getByLabel('Phone / WhatsApp number (optional)',{exact:true}).fill('-------');await page.getByRole('button',{name:'Save contact details',exact:true}).click();await page.getByText('Enter a valid contact phone number or leave it blank.',{exact:true}).waitFor();assert.equal(writes,0);
await page.getByLabel('Phone / WhatsApp number (optional)',{exact:true}).fill('+234 801 234 5678');await page.getByRole('button',{name:'Save contact details',exact:true}).click();await page.getByText('Private contact details saved. Changed details revoke earlier sharing permissions.',{exact:true}).waitFor();assert.equal(writes,1);assert.equal(otpRequests,0,'Contact edits must not send an OTP');
await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();await page.locator('.settings-row').filter({hasText:'Privacy & controls'}).click();await page.getByRole('heading',{name:'Privacy & controls',exact:true}).waitFor();assert.equal(await page.getByLabel('Phone / WhatsApp number (optional)',{exact:true}).inputValue(),'+234 801 234 5678');await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.locator('.settings-row').filter({hasText:'Change password'}).click();
await page.getByLabel('Current password',{exact:true}).fill('wrong-current');await page.getByLabel('New account password',{exact:true}).fill('replacement-password');await page.getByLabel('Confirm new password',{exact:true}).fill('does-not-match');await page.getByRole('button',{name:'Change password',exact:true}).click();await page.getByText('The new passwords do not match.',{exact:true}).waitFor();assert.equal(passwordUpdates,0);await page.getByLabel('Confirm new password',{exact:true}).fill('replacement-password');await page.getByRole('button',{name:'Change password',exact:true}).click();await page.getByText('Your current password could not be verified.',{exact:true}).waitFor();
await page.getByLabel('Current password',{exact:true}).fill('correct-password');await page.getByLabel('New account password',{exact:true}).fill('replacement-password');await page.getByLabel('Confirm new password',{exact:true}).fill('replacement-password');await page.getByRole('button',{name:'Change password',exact:true}).click();await page.getByText('Request a security code, enter the latest code from your account email and try again.',{exact:true}).waitFor();
await page.locator('summary').filter({hasText:'Security code requested?'}).click();await page.getByRole('button',{name:'Send security code',exact:true}).click();await page.getByText('Check your account email for the security code.',{exact:true}).waitFor();assert.equal(securityCodes,1);assert.equal(otpRequests,0);
await page.getByLabel('Current password',{exact:true}).fill('correct-password');await page.getByLabel('New account password',{exact:true}).fill('replacement-password');await page.getByLabel('Confirm new password',{exact:true}).fill('replacement-password');await page.getByLabel('Email security code',{exact:true}).fill('654321');await page.getByRole('button',{name:'Change password',exact:true}).click();await page.getByText('Password changed.',{exact:true}).waitFor();assert.equal(passwordUpdates,2);await page.getByRole('button',{name:'Back to Settings',exact:true}).click();
await page.locator('.settings-row').nth(2).click();await page.getByRole('heading',{name:'Verification & withdrawals',exact:true}).waitFor();await page.getByText('1 verified',{exact:true}).waitFor();for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}await page.setViewportSize({width:390,height:844});
await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('button',{name:'More navigation options',exact:true}).click();await page.locator('#primary-navigation').getByRole('button',{name:'Earn',exact:true}).evaluate(button=>button.click());await page.getByRole('tab',{name:'Rewards & Withdrawal',exact:true}).click();await page.getByRole('button',{name:'Request withdrawal',exact:true}).waitFor();await page.getByLabel('Withdrawal amount in naira',{exact:true}).fill('300');await page.getByLabel('Payout destination',{exact:true}).selectOption('fixture-destination');await page.getByRole('button',{name:'Request withdrawal',exact:true}).click();assert.equal(payoutRequests,0,'Above-balance request must not be submitted');
await page.getByLabel('Withdrawal amount in naira',{exact:true}).fill('100');await page.getByRole('button',{name:'Request withdrawal',exact:true}).click();await page.getByText('Saved successfully.',{exact:true}).waitFor();assert.equal(payoutRequests,1);await page.getByLabel('Withdrawal amount in naira',{exact:true}).fill('100');await page.getByLabel('Payout destination',{exact:true}).selectOption('fixture-destination');await page.getByRole('button',{name:'Request withdrawal',exact:true}).click();await page.getByRole('button',{name:'Request withdrawal',exact:true}).waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('input[name="amountNaira"]').max==='0');assert.equal(payoutRequests,2);assert.equal(await page.getByRole('button',{name:'Request withdrawal',exact:true}).isDisabled(),true);
await page.keyboard.press('Escape');
for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
await page.getByRole('button',{name:'Open account and sign-in'}).click({force:true});await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.getByRole('button',{name:'Delete account',exact:true}).click();await page.getByRole('heading',{name:'Delete account',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Delete account',exact:true}).last().isDisabled(),true);await page.getByLabel('Type your email to confirm.',{exact:true}).fill('wrong@example.invalid');assert.equal(await page.getByRole('button',{name:'Delete account',exact:true}).last().isDisabled(),true);await page.getByLabel('Type your email to confirm.',{exact:true}).fill(user.email);assert.equal(await page.getByRole('button',{name:'Delete account',exact:true}).last().isDisabled(),false);await page.getByRole('button',{name:'Cancel',exact:true}).last().click();await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();
await page.getByRole('button',{name:'Sign out',exact:true}).first().click();await page.getByRole('heading',{name:'Sign out of Project Goke?',exact:true}).waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).last().click();
assert.deepEqual(errors,[]);await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
