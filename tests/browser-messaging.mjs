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
const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
let accepted=false,sends=0,reads=0,uploads=0,failSend=false;let unread=true,emptyInbox=false;let olderInboxRequested=false;
const other='10000000-0000-4000-8000-000000000002',thread='60000000-0000-4000-8000-000000000001',group='50000000-0000-4000-8000-000000000001',mutedGroup='50000000-0000-4000-8000-000000000002',photo='70000000-0000-4000-8000-000000000001';
const yesterday=new Date(Date.now()-86400000).toISOString();
const messages=[{id:'80000000-0000-4000-8000-000000000099',sender_id:other,author_name:'Ada Okafor',author_avatar_url:null,body:'How are you?',media_id:null,created_at:yesterday}];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5O0AAAAASUVORK5CYII=','base64');
await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
await context.route('https://localhost/**',route=>{let p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
await context.route(`${backendUrl}/**`,async route=>{
 const req=route.request(),url=new URL(req.url());const b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={},status=200,headers={};
 if(url.pathname.endsWith('/device-access'))data={verified:true};
 else if(url.pathname.endsWith('/token'))data=session;
 else if(url.pathname.endsWith('/user'))data=user;
 else if(url.pathname.includes('/storage/v1/object/upload/sign/')){uploads++;data={Key:'app-photos/fixture',Id:photo};}
 else if(url.pathname.endsWith('/product-api'))data=b.action==='get_account_access'?{data:{roles:['requester'],aal:'aal1'}}:b.action==='get_my_age_status'?{data:{adultVerified:true,accountType:'regular',ageStatus:'adult',studentVerified:false,sellingAllowed:true}}:b.action==='get_student_verification'?{data:null}:b.action==='get_operations_queue'?{data:{reports:[],privacyRequests:[],audit:[]}}:{data:{}};
 else if(url.pathname.endsWith('/kyc-api'))data={data:[]};
 else if(url.pathname.endsWith('/public-feed'))data={data:b.feed==='community_directory'?[{id:group,slug:'engineers-association',name:'Engineers association',category_key:'Engineering',access_type:'open',created_at:new Date().toISOString(),rules:'Respect members',description:'Professional engineering discussion'},{id:mutedGroup,slug:'design-guild',name:'Design guild',category_key:'Design',access_type:'open',created_at:yesterday,rules:'Be kind and clear',description:'Design feedback and critique'}]:[]};
 else if(url.pathname.includes('/rest/v1/community_memberships'))data=[{community_id:group,status:'active'},{community_id:mutedGroup,status:'muted'}];
 else if(url.pathname.endsWith('/rest/v1/profiles')&&url.searchParams.get('select')==='account_setup_completed')data={account_setup_completed:true};
 else if(url.pathname.includes('/rest/v1/'))data=[];
 else if(url.pathname.endsWith('/messaging-api')){
  if(b.action==='inbox'){
   const latest=messages[messages.length-1];
   let unreadCount=0;for(let i=messages.length-1;i>=0;i--){if(messages[i].sender_id===user.id)break;unreadCount++;}
   data={data:{threads:accepted?[{id:thread,requester_id:other,recipient_id:user.id,status:'accepted',updated_at:latest.created_at,peer_id:other,display_name:'Ada Okafor',avatar_url:null,last_message:latest.body||(latest.media_id?'Photo':''),last_message_at:latest.created_at,last_message_sender_id:latest.sender_id,unread_count:unreadCount}]:[{id:thread,requester_id:other,recipient_id:user.id,status:'requested',updated_at:yesterday,peer_id:other,display_name:'Ada Okafor',avatar_url:null,last_message:'',last_message_at:null,last_message_sender_id:null,unread_count:0}]}};
  }
  else if(b.action==='respond_chat'){accepted=true;data={data:{saved:true}};}
  else if(b.action==='messages'){reads++;data={data:[...messages].reverse()};}
  else if(b.action==='send'){if(failSend){status=429;headers={'Retry-After':'60'};data={error:'Too many requests.'};}else{sends++;messages.push({id:'80000000-0000-4000-8000-'+String(sends).padStart(12,'0'),sender_id:user.id,author_name:'You',author_avatar_url:null,body:b.body,media_id:b.mediaId,created_at:new Date().toISOString()});data={data:messages.at(-1)};}}
  else if(b.action==='reserve_media'){assert.equal(b.purpose,'chat');assert.equal(b.mimeType,'image/jpeg');assert.ok(b.size<=2097152);data={data:{id:photo,path:'fixture/photo',token:'fixture-token'}};}
  else if(b.action==='complete_media')data={data:{saved:true}};
  else if(b.action==='read_media')data={data:{url:'data:image/png;base64,'+png.toString('base64')}};
  else if(b.action==='notifications'){olderInboxRequested=Boolean(b.before);data={data:emptyInbox?[]:b.before?[{id:'90000000-0000-4000-8000-000000000001',title:'Older update one',body:'Older inbox fixture one',kind:'review',read_at:null,created_at:new Date(Date.now()-86400000).toISOString()},{id:'90000000-0000-4000-8000-000000000002',title:'Older update two',body:'Older inbox fixture two',kind:'review',read_at:null,created_at:new Date(Date.now()-172800000).toISOString()}]:Array.from({length:30},(_,i)=>({id:i===0?photo:`90000000-0000-4000-8000-${String(i+10).padStart(12,'0')}`,title:i===0?'Verification update':i===2?'Someone liked your story':i===3?'Someone followed you':`Fixture update ${i}`,body:i===0?'Your verification status is now approved. Open the relevant section for details.':i===2?'Someone liked your story.':i===3?'Someone followed you.':`Inbox fixture ${i}`,kind:i===0?'review':i===2?'like':i===3?'follow':'admin',target_type:i===2||i===3?'profile':null,target_id:i===2||i===3?other:null,read_at:(i===0&&unread)||i===1?null:new Date().toISOString(),created_at:new Date(Date.now()-i*1000).toISOString()}))};}
  else if(b.action==='read_notice'){unread=false;data={data:{saved:true}};}
  else data={data:{saved:true}};
 }
 await route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('https://localhost/#account');await page.locator('#boot-splash').waitFor({state:'detached'});await page.getByLabel('Email address',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('correct-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();

const uploadPng=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=10;c.height=10;const x=c.getContext('2d');x.fillStyle='#28714e';x.fillRect(0,0,10,10);return c.toDataURL('image/png').split(',')[1];}),'base64');
await navigateTo(page,'Messages');assert.equal(await page.locator('#page-title').evaluate(e=>e===document.activeElement),true,'Page title receives focus after in-app navigation');assert.equal(await page.getByText('Your account ID:',{exact:false}).count(),0,'Messages never exposes an account-ID form');assert.equal((await page.locator('.messaging-panel').innerText()).includes(user.id),false,'Messages never exposes raw account identifiers');
await page.getByRole('button',{name:'Accept request',exact:true}).waitFor();
const adaOpen=page.getByRole('button',{name:'Open conversation with Ada Okafor',exact:true});
assert.equal(await adaOpen.count(),0);
const requestedRow=page.locator('.mp-thread-row').filter({hasText:'Ada Okafor'});
await requestedRow.waitFor();
assert.equal(await requestedRow.locator('.mp-thread-preview').innerText(),'Chat request');
assert.equal(await requestedRow.locator('time').innerText(),'Yesterday');
assert.equal(await requestedRow.locator('.mp-avatar').innerText(),'AO');
const listText=await page.locator('.mp-thread-list').innerText();
assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}/i.test(listText)||/Member\s+7a/i.test(listText),false,'Chat lists must not expose raw member IDs');
await page.getByRole('button',{name:'Accept request',exact:true}).click();
await adaOpen.waitFor();
const acceptedRow=page.locator('.mp-thread-row').filter({hasText:'Ada Okafor'});
assert.equal(await acceptedRow.locator('.mp-thread-preview').innerText(),'How are you?');
assert.equal(await acceptedRow.locator('.mp-unread').innerText(),'1');
assert.equal(await acceptedRow.locator('time').innerText(),'Yesterday');
await adaOpen.click();
await page.getByRole('heading',{name:'Ada Okafor',exact:true}).waitFor();
await page.locator('.mp-day-divider').filter({hasText:'Yesterday'}).waitFor();
const yesterdayBubble=page.locator('.mp-message-row.other').filter({hasText:'How are you?'});
await yesterdayBubble.waitFor();
assert.equal(await yesterdayBubble.locator('time').innerText(),'Yesterday');
const chatMenuButton=()=>page.getByRole('button',{name:'Chat options',exact:true});
await chatMenuButton().click();
const privateMenu=page.getByRole('menu',{name:'Chat options',exact:true});
for(const item of ['View profile','Mute','Block member','Report','Close chat'])assert.equal(await privateMenu.getByRole('menuitem',{name:item,exact:true}).count(),1,`Private chat menu shows ${item}`);
await privateMenu.getByRole('menuitem',{name:'Mute',exact:true}).click();
await page.locator('.mp-chat-title').filter({hasText:'Muted'}).waitFor();
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Unmute',exact:true}).click();
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Report',exact:true}).click();
let dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Report conversation',exact:true}).waitFor();
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Block member',exact:true}).click();
dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Block this member?',exact:true}).waitFor();
assert.equal(await dialog.getByRole('button',{name:'Block member',exact:true}).count(),1);
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Close chat',exact:true}).click();
dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Close this chat?',exact:true}).waitFor();
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
await page.getByLabel('Message',{exact:true}).fill('A private hello');
const sendButton=page.getByRole('button',{name:'Send message',exact:true});
assert.equal(await sendButton.isDisabled(),false);
await sendButton.click();await page.locator('.chat-stream').getByText('A private hello',{exact:true}).waitFor();assert.equal(sends,1);
assert.equal(await page.getByText('Sending…',{exact:true}).count(),0,'Optimistic messages must not show Sending text');
await page.locator('.mp-day-divider').filter({hasText:'Today'}).waitFor();
const ownBubble=page.locator('.mp-message-row.own').filter({hasText:'A private hello'});
await ownBubble.waitFor();
assert.equal(await ownBubble.locator('time').innerText(),'Just now');
await page.getByLabel('Attach chat photo',{exact:true}).setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:uploadPng});await page.getByText('Photo ready. Send it with your message.',{exact:true}).waitFor().catch(async e=>{console.error('Photo fixture alerts:',await page.locator('[role=alert]').allTextContents());throw e;});assert.equal(uploads,1);assert.equal(await page.getByText('Preparing photo',{exact:false}).count(),0,'Raw preparing copy is replaced by the inline spinner and preview');const photoPreview=page.locator('.mp-photo-preview img');await photoPreview.waitFor();assert.equal(await photoPreview.count(),1,'A ready photo shows an inline preview before sending');assert.equal(await page.getByRole('button',{name:'Send message',exact:true}).isDisabled(),false,'Send stays enabled when a photo is ready');await page.getByRole('button',{name:'Send message',exact:true}).click();await page.getByRole('button',{name:'View photo',exact:true}).click();await page.getByRole('img',{name:'Shared photo',exact:true}).waitFor();assert.equal(await page.locator('.mp-photo-preview').count(),0,'Sending clears the inline attachment preview');
await page.getByRole('button',{name:'Back to conversations',exact:true}).click();
assert.equal(await page.locator('.mp-thread-row').filter({hasText:'Ada Okafor'}).locator('.mp-unread').count(),0,'Opening a chat clears its unread badge');
const associationChat=page.locator('.chat-group-button').filter({hasText:'Engineers association'});await associationChat.waitFor({state:'visible'});assert.equal(await associationChat.count(),1,'The active Engineers association membership appears once');assert.equal(await associationChat.locator('b').innerText(),'Engineers association','The association chat shows its community name');assert.equal(await associationChat.locator('span').innerText(),'Engineering','The association chat shows its category');
assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}/i.test(await page.locator('.mp-group-list').innerText()),false,'Group chat lists must not expose raw IDs');
const mutedChat=page.locator('.chat-group-button').filter({hasText:'Design guild'});
await mutedChat.waitFor({state:'visible'});
await mutedChat.click();
await page.getByRole('heading',{name:'Design guild',exact:true}).waitFor();
await page.getByText("You can read this chat but can't post.",{exact:true}).waitFor();
assert.equal(await page.getByLabel('Message',{exact:true}).count(),0,'Read-only groups hide the composer');
await page.getByRole('button',{name:'Back to conversations',exact:true}).click();
await associationChat.click();await page.getByRole('heading',{name:'Engineers association',exact:true}).waitFor();
await page.locator('.mp-message-row.other .mp-avatar-sm').first().waitFor({timeout:15000});
assert.ok(reads>=3);
assert.ok(await page.locator('.mp-message-row.other .mp-avatar-sm').count()>=1,'Group messages show sender avatars');
await chatMenuButton().click();
const groupMenu=page.getByRole('menu',{name:'Chat options',exact:true});
for(const item of ['Group info','Group rules','Mute','Leave group','Report group'])assert.equal(await groupMenu.getByRole('menuitem',{name:item,exact:true}).count(),1,`Group chat menu shows ${item}`);
await groupMenu.getByRole('menuitem',{name:'Group rules',exact:true}).click();
dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Group rules',exact:true}).waitFor();
await dialog.getByText('Respect members',{exact:true}).waitFor();
await dialog.getByRole('button',{name:'Close',exact:true}).click();
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Leave group',exact:true}).click();
dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Leave Engineers association?',exact:true}).waitFor();
assert.equal(await dialog.getByRole('button',{name:'Leave group',exact:true}).count(),1);
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
assert.equal(await page.getByRole('heading',{name:'Engineers association',exact:true}).count(),1,'Cancelling Leave keeps the group open');
await chatMenuButton().click();
await page.getByRole('menuitem',{name:'Report group',exact:true}).click();
dialog=page.getByRole('dialog');
await dialog.getByRole('heading',{name:'Report group',exact:true}).waitFor();
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
await page.getByLabel('Message',{exact:true}).fill('Engineering discussion');await page.getByRole('button',{name:'Send message',exact:true}).click();await page.locator('.chat-stream').getByText('Engineering discussion',{exact:true}).waitFor();
for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>{const state={screen:'notifications'};window.history.pushState(state,'','#notifications');window.dispatchEvent(new PopStateEvent('popstate',{state}));});await page.locator('#page-title').waitFor();assert.equal(await page.locator('#page-title').textContent(),'Notifications');await page.getByText('Your verification status is now approved. Open the relevant section for details.',{exact:true}).waitFor();assert.equal(await page.locator('.notice-card').count(),30);
 const inboxLayout=await page.evaluate(()=>{
  const heading=document.querySelector('.page-heading')?.getBoundingClientRect(),toolbar=document.querySelector('.notification-toolbar')?.getBoundingClientRect(),refresh=document.querySelector('.notification-refresh')?.getBoundingClientRect(),firstCard=document.querySelector('.notice-card')?.getBoundingClientRect(),firstCopy=document.querySelector('.notice-card .notice-open-copy')?.getBoundingClientRect(),cardStyle=document.querySelector('.notice-card')?getComputedStyle(document.querySelector('.notice-card')):null;
  if(!heading||!toolbar||!refresh||!firstCard||!firstCopy||!cardStyle)return null;
  return {headingGap:firstCard.top-heading.bottom,headingToPanel:(document.querySelector('.notification-inbox-panel')?.getBoundingClientRect().top??0)-heading.bottom,toolbarHeight:toolbar.height,refreshWidth:refresh.width,refreshHeight:refresh.height,cardTopGap:firstCopy.top-firstCard.top,cardPaddingTop:parseFloat(cardStyle.paddingTop),toolbarToCard:firstCard.top-toolbar.bottom};
 });
 assert.ok(inboxLayout&&inboxLayout.headingToPanel<=6&&inboxLayout.headingGap<=80&&inboxLayout.toolbarHeight<=36&&inboxLayout.refreshWidth<=36&&inboxLayout.refreshHeight<=36&&inboxLayout.cardPaddingTop<=10&&inboxLayout.toolbarToCard<=30,`Notification inbox must stay compact with a small refresh action and no large top gap: ${JSON.stringify(inboxLayout)}`);
 await page.getByRole('button',{name:'Open notification: Verification update',exact:true}).click();const verificationHeading=page.locator('.settings-detail-page .settings-detail-heading h2');await verificationHeading.waitFor({state:'visible'});assert.equal(await verificationHeading.textContent(),'Verification','Verification notification opens the verification detail page');assert.equal(await page.getByRole('heading',{name:'Settings & privacy',exact:true}).count(),0,'Verification notification does not dump users on generic Settings');assert.equal(await page.getByRole('button',{name:'Back to Notifications',exact:true}).count(),1,'Verification notification labels its back control for Notifications');await page.getByRole('button',{name:'Back to Notifications',exact:true}).click();await page.getByRole('button',{name:'Older notifications',exact:true}).waitFor();assert.equal(await page.locator('#page-title').textContent(),'Notifications','On-screen back returns to Notifications');await page.getByRole('button',{name:'Open notification: Verification update',exact:true}).click();await verificationHeading.waitFor({state:'visible'});await page.goBack();await page.getByRole('button',{name:'Older notifications',exact:true}).waitFor();assert.equal(await page.locator('#page-title').textContent(),'Notifications','System back returns to Notifications');await page.getByRole('button',{name:'Older notifications',exact:true}).click();await page.getByText('Older inbox fixture one',{exact:true}).waitFor();assert.equal(olderInboxRequested,true);assert.equal(await page.locator('.notice-card').count(),32,'Older notifications append without replacing the latest page');await page.getByRole('button',{name:'Latest notifications',exact:true}).click();await page.getByText('Older inbox fixture one',{exact:true}).waitFor({state:'detached'});assert.equal(await page.locator('.notice-card').count(),30,'Latest notifications returns to the first page');assert.equal(await page.getByText('Older inbox fixture one',{exact:true}).count(),0,'Latest page replaces older notifications');assert.equal(await page.getByText('Send an administrator update',{exact:true}).count(),0);await page.getByRole('button',{name:'Open notification: Someone liked your story',exact:true}).click();await page.getByRole('heading',{name:'Social',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Profile',exact:true}).count(),0,'Like notifications open the social profile destination rather than account settings');await page.goBack();await page.getByRole('button',{name:'Open notification: Someone followed you',exact:true}).click();await page.getByRole('heading',{name:'Social',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Profile',exact:true}).count(),0,'Follow notifications open the social profile destination rather than account settings');await page.goBack();await page.getByRole('button',{name:'Mark as read',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.notice-card.unread').length===0,{timeout:5000});assert.equal(unread,false,'The server accepted the read update');emptyInbox=true;await page.getByRole('button',{name:'Refresh inbox',exact:true}).click();await page.getByRole('heading',{name:'You’re all caught up',exact:true}).waitFor();const emptyHeight=await page.locator('.notification-empty').evaluate(element=>element.getBoundingClientRect().height);assert.ok(emptyHeight<=175,`Notification empty state must stay compact: ${emptyHeight}px`);
await page.evaluate(()=>{const state={screen:'notifications'};window.history.pushState(state,'','#notifications');window.dispatchEvent(new PopStateEvent('popstate',{state}));});await page.locator('#page-title').waitFor();assert.equal(await page.locator('#page-title').textContent(),'Notifications');assert.equal(await page.getByText('Send an administrator update',{exact:true}).count(),0,'The APK inbox must not expose administrator tooling even when a staff role is configured.');assert.equal(await page.getByLabel('Recipient account ID',{exact:true}).count(),0);
await navigateTo(page,'Messages');await page.getByRole('button',{name:'Open conversation with Ada Okafor',exact:true}).click();failSend=true;await page.getByLabel('Message',{exact:true}).fill('Keep this draft');await page.getByRole('button',{name:'Send message',exact:true}).click();await page.getByText('Too many requests. Try again in 60 seconds.',{exact:true}).waitFor();assert.equal(await page.locator('.messaging-panel textarea').inputValue(),'Keep this draft');
const failedBubble=page.locator('.mp-bubble.failed').filter({hasText:'Keep this draft'});
await failedBubble.waitFor();
assert.equal(await failedBubble.getByText('Not sent',{exact:true}).count(),1);
assert.equal(await failedBubble.getByRole('button',{name:'Retry',exact:true}).count(),1);
assert.equal(await page.getByText('Sending…',{exact:true}).count(),0);
assert.equal(sends,3);
assert.deepEqual(errors,[]);if(process.env.QA_SCREENSHOT){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:process.env.QA_SCREENSHOT,fullPage:false});}await browser.close();console.log('Messaging browser fixtures passed: request acceptance, real names/avatars/relative times/unread, private and group 3-dot menus, read-only group composer, no raw IDs, private/association chat, optimistic send with failed retry, resized upload, private photo preview, recipient inbox/read state, no admin tooling, 429 cooldown/draft preservation and 320/390/1440 layouts. No real message, device or push was created.');
})().catch(e=>{console.error(e);process.exit(1)});
