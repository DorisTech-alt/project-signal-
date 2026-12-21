import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const backend=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'photo@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 const token=['e30',Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
 const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session,key})=>{localStorage.setItem('signal:introduction:v1','done');localStorage.setItem(key,JSON.stringify(session));},{session,key:`sb-${new URL(backend).hostname.split('.')[0]}-auth-token`});
 const mediaId='70000000-0000-4000-8000-000000000001',postId='71000000-0000-4000-8000-000000000001',date=new Date().toISOString();
 let reserved=0,uploaded=0,completed=0,published=0,photoReads=0;const events=[];
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url()),b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api')){events.push({action:b.action,route:'product-api'});
   if(b.action==='get_account_access')data={data:{roles:['requester'],aal:'aal1'}};
   else if(b.action==='get_my_age_status')data={data:{adultVerified:true}};
   else if(b.action==='create_social_post'){assert.equal(b.mediaId,mediaId);assert.equal(b.body,'A useful community photo');published++;data={data:{id:postId,status:'published',media_id:mediaId}};}
   else data={data:{}};
  }else if(url.pathname.endsWith('/public-feed')){
   if(b.feed==='social_post_feed'||b.feed==='social_following_post_feed')data={data:published?[{id:postId,author_id:user.id,author_name:'Fixture member',body:'A useful community photo',media_id:mediaId,created_at:date,like_count:0,comment_count:0,liked_by_me:false}]:[]};
  }else if(url.pathname.endsWith('/messaging-api')){events.push({action:b.action,method:req.method()});
   if(b.action==='reserve_media'){assert.equal(b.purpose,'social');assert.equal(b.mimeType,'image/png');assert.ok(b.size>0&&b.size<=2097152);reserved++;data={data:{id:mediaId,path:`${user.id}/${mediaId}`,token:'signed-upload-fixture'}};}
   else if(b.action==='complete_media'){assert.equal(b.id,mediaId);completed++;data={data:{saved:true}};}
   else if(b.action==='read_social_media'){assert.equal(b.id,mediaId);photoReads++;data={data:{url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5O0AAAAASUVORK5CYII='}};}
   else data={data:{}};
  }else if(url.pathname.includes('/storage/v1/')){uploaded++;events.push({storage:url.pathname,method:req.method()});data={Key:`app-photos/${user.id}/${mediaId}`,Id:mediaId};}
  else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const nav=async name=>{await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.locator('.side-nav').getByRole('button',{name,exact:true}).click();};
 await page.goto('https://localhost/#account');await page.getByRole('heading',{name:'Account access',exact:true}).waitFor();
 await nav('Social');await page.getByLabel('Share an update',{exact:true}).waitFor();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5O0AAAAASUVORK5CYII=','base64');
 await page.locator('#social-post-photo').setInputFiles({name:'community.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>{const button=document.querySelector('.social-compose button[type="submit"]');return Boolean(button&&!button.disabled);});
 await page.getByLabel('Share an update',{exact:true}).fill('A useful community photo');
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByText('Your update has been published.',{exact:true}).waitFor();
 const count=(predicate)=>events.filter(predicate).length;
 assert.equal(count(e=>e.route==='product-api'&&e.action==='create_social_post'),1,'A single photo post must be created after upload completion');
 assert.equal(count(e=>e.action==='reserve_media'),1,'One private upload reservation is required');
 assert.equal(count(e=>e.storage),1,'The image must upload through the signed storage URL');
 assert.equal(count(e=>e.action==='complete_media'),1,'The uploaded image must be completed before publishing');
 await page.getByRole('button',{name:'View photo',exact:true}).click();
 await page.getByRole('img',{name:'Shared photo',exact:true}).waitFor();
 assert.equal(photoReads,1);assert.deepEqual(errors,[]);
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}px`);}
 console.log('Social photo browser checks passed: authenticated upload reservation, private signed upload, server completion, post binding, authorized photo preview and responsive layouts. All backend responses are fixtures; no real account or photo was created.');
} finally {await browser.close();}
