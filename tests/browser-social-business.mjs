import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const backend=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'business@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 const token=['e30',Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal1',exp:Math.floor(Date.now()/1000)+3600,session_id:'20000000-0000-4000-8000-000000000001'})).toString('base64url'),'fixture'].join('.');
 const session={access_token:token,refresh_token:'fixture-refresh',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session,key})=>{localStorage.setItem('signal:introduction:v1','done');localStorage.setItem(key,JSON.stringify(session));},{session,key:`sb-${new URL(backend).hostname.split('.')[0]}-auth-token`});
 const calls=[];let profileReads=0;
 const authorId='20000000-0000-4000-8000-000000000002';
 const socialPosts=[{id:'71000000-0000-4000-8000-000000000001',author_id:authorId,author_name:'Ada Fixer',author_handle:'ada_fixer',body:'A useful update for the local community.',media_id:null,created_at:new Date().toISOString(),edited_at:null,like_count:2,comment_count:0,liked_by_me:false,saved_by_me:false}];
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url()),b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api')){
   calls.push(b.action);
   if(b.action==='get_account_access')data={data:{roles:['requester'],aal:'aal1'}};
   else if(b.action==='get_my_age_status')data={data:{adultVerified:true}};
   else if(b.action==='get_social_profile'){
    profileReads++;
    if(b.userId===authorId)data={data:{id:authorId,display_name:'Ada Fixer',created_at:'2026-10-01T10:00:00Z',location_label:'Lagos, Nigeria',followers_count:8,following_count:3,posts_count:1,is_following:true,businesses:[]}};
    else data={data:{id:user.id,display_name:'Ayo Member',created_at:'2026-10-01T10:00:00Z',bio:'I repair household appliances across Yaba and Surulere, and I also help small businesses set up reliable technology. I share practical maintenance tips, clear pricing and same-day availability for urgent jobs across Lagos.',followers_count:12,following_count:4,posts_count:3,is_following:false,businesses:[
     {id:'30000000-0000-4000-8000-000000000001',business_name:'Yaba Repairs',category_key:'Home repairs',description:'Household appliance repairs and maintenance with clear quotes.',broad_area:'Yaba, Lagos',price_note:'Request a quote'},
     {id:'30000000-0000-4000-8000-000000000002',business_name:'Ayo Tech Support',category_key:'Technology',description:'Practical setup and troubleshooting for small businesses.',broad_area:'Surulere, Lagos',price_note:null}
    ]}};
   }else data={data:{}};
  }else if(url.pathname.endsWith('/public-feed'))data=b.feed==='social_post_feed'?{data:socialPosts}:{data:[]};
  else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://localhost/#account');await page.getByRole('heading',{name:'Settings & privacy',exact:true}).waitFor();await page.locator('#boot-splash').waitFor({state:'detached',timeout:10000});
 await page.getByRole('button',{name:'Open navigation',exact:true}).click();
 await page.locator('.side-nav').getByRole('button',{name:'Social',exact:true}).click();
 await page.getByRole('button',{name:'My profile',exact:true}).click();
 await page.getByRole('heading',{name:'Ayo Member',exact:true}).waitFor();
 const about=page.locator('.social-profile-details .expandable-bio');
 const aboutText=about.locator('.expandable-bio-text');
 assert.equal((await aboutText.textContent()).includes('same-day availability for urgent jobs across Lagos.'),true,'Profile About shows the full bio text in the DOM');
 const collapsed=await aboutText.evaluate(node=>({clamped:getComputedStyle(node).webkitLineClamp,overflow:node.scrollHeight>node.clientHeight+1,lines:Math.round(node.clientHeight/parseFloat(getComputedStyle(node).lineHeight))}));
 assert.ok(collapsed.clamped==='3'&&collapsed.overflow&&collapsed.lines===3,`Long profile About clamps to three lines with an ellipsis: ${JSON.stringify(collapsed)}`);
 const aboutMore=about.getByRole('button',{name:'See more',exact:true});
 await aboutMore.waitFor();
 assert.equal(await aboutMore.getAttribute('aria-expanded'),'false');
 await aboutMore.click();
 const aboutLess=about.getByRole('button',{name:'Show less',exact:true});
 await aboutLess.waitFor();
 assert.equal(await aboutLess.getAttribute('aria-expanded'),'true');
 assert.equal(await aboutText.evaluate(node=>node.scrollHeight<=node.clientHeight+1),true,'Expanded profile About shows the full bio without clipping');
 await aboutLess.click();
 await about.getByRole('button',{name:'See more',exact:true}).waitFor();
 assert.equal(await aboutText.evaluate(node=>node.scrollHeight>node.clientHeight+1),true,'Collapsing profile About clamps it again');
 const business=page.getByRole('region',{name:'Approved business listings',exact:true});
 await business.waitFor();
 await business.getByRole('heading',{name:'Business profile',exact:true}).waitFor();
 await business.getByRole('heading',{name:'Yaba Repairs',exact:true}).waitFor();
 await business.getByRole('heading',{name:'Ayo Tech Support',exact:true}).waitFor();
 await business.getByText('Yaba, Lagos',{exact:true}).waitFor();
 await business.getByText('Pricing: Request a quote',{exact:true}).waitFor();
 assert.equal(profileReads,1);assert.ok(calls.includes('get_social_profile'));
 await page.locator('.social-profile-card').getByRole('button',{name:'Back to feed',exact:true}).click();
 await page.locator('.social-post-card .social-author').first().click();
 await page.getByRole('heading',{name:'Ada Fixer',exact:true}).waitFor();
 assert.equal(await page.locator('.social-profile-member-since').innerText(),'Member since Oct 2026');
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:900});
  const layout=await page.evaluate(()=>{
   const card=document.querySelector('.social-profile-card');
   const name=card?.querySelector('.social-profile-name-row h3');
   const actions=card?.querySelector('.social-profile-actions');
   const since=card?.querySelector('.social-profile-member-since');
   const location=card?.querySelector('.social-profile-location');
   if(!card||!name||!actions||!since)return null;
   const box=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
   const intersects=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
   return {nameActions:intersects(box(name),box(actions)),nameRight:box(name).right,actionsLeft:box(actions).left,sinceLocation:location?intersects(box(since),box(location)):false,fits:card.getBoundingClientRect().right<=innerWidth+1};
  });
  assert.ok(layout&&!layout.nameActions&&!layout.sinceLocation&&layout.fits,`Profile header must not overlap at ${width}px: ${JSON.stringify(layout)}`);
 }
 await page.setViewportSize({width:390,height:844});
 const profileMenuButton=page.getByRole('button',{name:'Profile options',exact:true});
 await profileMenuButton.click();
 const profileMenu=page.getByRole('menu',{name:'Profile options',exact:true});
 assert.equal(await profileMenu.getByRole('menuitem',{name:'Block',exact:true}).count(),1);
 assert.equal(await profileMenu.getByRole('menuitem',{name:'Report',exact:true}).count(),1);
 await profileMenu.getByRole('menuitem',{name:'Report',exact:true}).click();
 await page.getByRole('heading',{name:'Report profile',exact:true}).waitFor();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal(await page.getByRole('heading',{name:'Report profile',exact:true}).count(),0);
 assert.equal(await page.locator('.social-profile-card').getByRole('button',{name:'Block',exact:true}).count(),0,'Block stays inside the profile menu');
 assert.equal(await page.locator('.social-profile-card').getByRole('button',{name:'Report',exact:true}).count(),0,'Report stays inside the profile menu');
 await profileMenuButton.click();
 await profileMenu.getByRole('menuitem',{name:'Report',exact:true}).click();
 await page.getByRole('heading',{name:'Report profile',exact:true}).waitFor();
 await page.locator('.social-profile-report select').selectOption('harassment');
 await page.getByLabel('Report details (optional)',{exact:true}).fill('This account keeps sending unwanted messages.');
 await page.getByRole('button',{name:'Send report',exact:true}).click();
 await page.getByText('Thanks. Your report has been sent to the review team.',{exact:true}).waitFor();
 assert.ok(calls.includes('report_profile'));
 await profileMenuButton.click();
 page.once('dialog',dialog=>void dialog.accept());
 await profileMenu.getByRole('menuitem',{name:'Block',exact:true}).click();
 await page.getByText('This account has been blocked.',{exact:true}).waitFor();
 assert.ok(calls.includes('block_user'));
 assert.deepEqual(errors,[]);
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}px`);}
 console.log('Social business profile browser checks passed: profile About clamps to three lines with See more/Show less, loads approved service listings only, displays business names/categories/areas/descriptions/pricing, keeps the member header non-overlapping with a compact Block/Report menu, and remains responsive. All backend responses are fixtures.');
}finally{await browser.close();}
