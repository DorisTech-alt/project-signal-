import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url)),backend=process.env.VITE_SUPABASE_URL||'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'test@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 const token=['e30',Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
 const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session,key})=>{localStorage.setItem('signal:introduction:v1','done');localStorage.setItem(key,JSON.stringify(session));},{session,key:`sb-${new URL(backend).hostname.split('.')[0]}-auth-token`});
 const other='10000000-0000-4000-8000-000000000002',thread='60000000-0000-4000-8000-000000000001',photo='70000000-0000-4000-8000-000000000001',date=new Date().toISOString();
 let failInbox=true,failGroups=true,sendCount=0,photoId=photo,photoUrl='',holdPhoto=false,releasePhoto,photoStarted,firstLoadResolve;
 const firstLoad=new Promise(resolve=>firstLoadResolve=resolve);let holdInbox=false,inboxCalls=0,releaseInbox;
 const messages=[{id:'80000000-0000-4000-8000-000000000001',sender_id:other,author_name:'Other member',body:'A shared photo.',media_id:photo,created_at:date}],sendKeys=[];
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url());const b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api'))data=b.action==='get_account_access'?{data:{roles:['requester'],aal:'aal1'}}:b.action==='get_my_age_status'?{data:{adultVerified:true}}:{data:{}};
  else if(url.pathname.endsWith('/public-feed')&&b.feed==='community_directory'&&failGroups){status=503;data={error:'Groups unavailable'};}
  else if(url.pathname.endsWith('/kyc-api'))data={data:[]};
  else if(url.pathname.endsWith('/messaging-api')){
   switch(b.action){
    case 'notifications':inboxCalls++;if(holdInbox){holdInbox=false;await new Promise(resolve=>{releaseInbox=resolve;firstLoadResolve();});data={data:[{id:photo,title:'Stale notice',body:'Older response',kind:'admin',read_at:null,created_at:date}]};}else if(failInbox){status=503;data={error:'Inbox temporarily unavailable.'};}else data={data:[{id:photo,title:'Latest notice',body:'Current response',kind:'admin',read_at:null,created_at:date}]};break;
    case 'read_notice':data={data:{saved:true}};break;
    case 'inbox':data={data:{threads:[{id:thread,requester_id:other,recipient_id:user.id,status:'accepted',updated_at:date,peer_id:other,display_name:'Other member',avatar_url:null,last_message:'A shared photo.',last_message_at:date,last_message_sender_id:other,unread_count:1}]}};break;
    case 'messages':data={data:messages.map(m=>({...m,media_id:m.media_id?photoId:null})).reverse()};break;
    case 'read_media':if(holdPhoto){holdPhoto=false;await new Promise(resolve=>{releasePhoto=resolve;photoStarted();});}data={data:{url:photoUrl}};break;
    case 'send':sendCount++;sendKeys.push(b.clientId);if(sendCount===1)data={};else{messages.push({id:'90000000-0000-4000-8000-000000000001',sender_id:user.id,author_name:'You',body:b.body,media_id:null,created_at:date});data={data:messages.at(-1)};}break;
    default:data={data:{saved:true}};
   }
  }else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const button=name=>page.getByRole('button',{name,exact:true});
 const nav=async name=>{await button('Open navigation').click();await page.locator('.side-nav').getByRole('button',{name,exact:true}).click();};
 await page.goto('https://localhost/#account');await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();await page.locator('#boot-splash').waitFor({state:'detached',timeout:10000});photoUrl=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png');});
 await button('Open notifications').click();const inboxAlert=page.getByRole('alert').filter({hasText:'Inbox temporarily unavailable.'});await inboxAlert.waitFor();const errorState=await inboxAlert.evaluate(element=>{const style=getComputedStyle(element),box=element.getBoundingClientRect();return {paddingTop:parseFloat(style.paddingTop),paddingBottom:parseFloat(style.paddingBottom),height:box.height};});assert.ok(errorState.paddingTop<=10&&errorState.paddingBottom<=10&&errorState.height<=96,`Notification error state must stay compact: ${JSON.stringify(errorState)}`);assert.equal(await page.getByText('Your inbox is clear.',{exact:true}).count(),0);failInbox=false;await button('Retry inbox').click();await page.getByText('Latest notice',{exact:true}).waitFor();
 // A delayed older refresh cannot replace a newer push-triggered response.
 holdInbox=true;await button('Refresh inbox').click();await firstLoad;await page.evaluate(()=>window.dispatchEvent(new Event('signal:inbox-update')));await page.waitForFunction(()=>!document.querySelector('[role=status]')?.textContent?.includes('Loading inbox'));releaseInbox();await page.getByText('Latest notice',{exact:true}).waitFor();assert.equal(await page.getByText('Stale notice',{exact:true}).count(),0);
 await button('Mark as read').click();await page.waitForFunction(()=>document.querySelectorAll('.notice-card.unread').length===0);assert.equal(await page.getByText('Read',{exact:true}).count(),0,'Read clutter is not rendered on notification rows');
 await nav('Messages');await button('Open conversation with Other member').waitFor();await page.getByRole('alert').filter({hasText:'Association chats could not be loaded.'}).waitFor();assert.equal(await page.getByText('No conversations yet.',{exact:true}).count(),0);await button('Open conversation with Other member').click();await page.getByText('A shared photo.',{exact:true}).waitFor();
 await button('View photo').click();await page.getByRole('img',{name:'Shared photo',exact:true}).waitFor();photoId='70000000-0000-4000-8000-000000000002';await button('Back to conversations').click();await button('Open conversation with Other member').click();await button('View photo').waitFor();assert.equal(await page.getByRole('img',{name:'Shared photo',exact:true}).count(),0,'New media ID clears the prior private URL');
 holdPhoto=true;const started=new Promise(resolve=>photoStarted=resolve);await button('View photo').click();await started;await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});releasePhoto();await button('View photo').waitFor();assert.equal(await page.getByRole('img',{name:'Shared photo',exact:true}).count(),0,'Hidden preview must not reopen after a delayed response');await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
 await page.getByLabel('Message',{exact:true}).fill('Keep my unconfirmed message.');await button('Send message').click();await page.getByRole('alert').filter({hasText:'We could not confirm this request.'}).waitFor();assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'Keep my unconfirmed message.');
 const failedBubble=page.locator('.mp-bubble.failed').filter({hasText:'Keep my unconfirmed message.'});await failedBubble.waitFor();assert.equal(await failedBubble.getByText('Not sent',{exact:true}).count(),1);assert.equal(await failedBubble.getByRole('button',{name:'Retry',exact:true}).count(),1);assert.equal(await page.getByText('Sending…',{exact:true}).count(),0);
 await button('Send message').click();await page.locator('.chat-stream').getByText('Keep my unconfirmed message.',{exact:true}).waitFor();assert.equal(sendKeys[0],sendKeys[1]);assert.equal(sendCount,2);assert.deepEqual(errors,[]);
 console.log('Reliability browser checks passed: inbox failure/retry and stale-response suppression, partial association-feed failure preserves private chats, private-photo ID/visibility races, unconfirmed message keeps its draft and retry key. All responses are fixtures.');
}finally{await browser.close();}
