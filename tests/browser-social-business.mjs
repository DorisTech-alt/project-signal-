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
 let connectionsCalls=0,connectionsFailure=false,connectionsEmpty=false,holdConnections=false,releaseConnections=null,waitConnectionsHit=null;
 let connectionFollowFailure=false;
 const connectionListCalls=[];
 const connectionFollowCalls=[];
 const authorId='20000000-0000-4000-8000-000000000002';
 const socialPosts=[{id:'71000000-0000-4000-8000-000000000001',author_id:authorId,author_name:'Ada Fixer',author_handle:'ada_fixer',body:'A useful update for the local community.',media_id:null,created_at:new Date().toISOString(),edited_at:null,like_count:2,comment_count:3,liked_by_me:false,saved_by_me:false}];
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url()),b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api')){
   calls.push(b.action);
   if(b.action==='get_account_access')data={data:{roles:['requester'],aal:'aal1'}};
   else if(b.action==='get_my_age_status')data={data:{adultVerified:true}};
   else if(b.action==='get_social_connections'){
    connectionsCalls++;connectionListCalls.push({userId:b.userId,kind:b.kind});
    waitConnectionsHit?.();waitConnectionsHit=null;
    if(holdConnections)await new Promise(resolve=>{releaseConnections=resolve;});
    if(connectionsFailure){status=503;data={error:`Couldn't load ${b.kind}. Try again.`};}
    else if(connectionsEmpty)data={data:[]};
    else if(b.kind==='followers')data={data:[
     {id:authorId,display_name:'Ada Fixer',username:'ada_fixer',location_label:'Lagos, Nigeria',photo_url:null,early_supporter:true,is_following:true},
     {id:'20000000-0000-4000-8000-000000000003',display_name:'Bola Trader',username:'bola_trader',city:'Abeokuta',state_name:'Ogun',photo_url:null,early_supporter:false,is_following:false},
     {id:user.id,display_name:'Ayo Member',username:'ayo_member',location_label:'Lagos, Nigeria',photo_url:null,early_supporter:false,is_following:false}
    ]};
    else data={data:[{id:'20000000-0000-4000-8000-000000000004',display_name:'Chidi Builder',username:'chidi_builder',location_label:null,photo_url:null,early_supporter:false,is_following:false}]};
   }else if(b.action==='set_user_follow'){
    connectionFollowCalls.push(b);
    if(connectionFollowFailure){status=503;data={error:"Couldn't update the follow. Try again."};}
    else data={data:{following:b.following,followers_count:13}};
   }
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

 // Followers opens a dedicated list destination with back, count, search and profile navigation.
 const connectionsHit=new Promise(resolve=>{waitConnectionsHit=resolve;});
 holdConnections=true;
 await page.locator('.social-profile-stats').getByRole('button',{name:/Followers/}).click();
 await page.locator('.social-connections-page').waitFor();
 assert.equal(await page.locator('.social-connections-page .social-connection-skeleton').count(),3,'followers load with skeleton rows');
 assert.equal(await page.locator('.social-profile-card').count(),0,'followers opens a dedicated destination instead of staying inline');
 assert.equal(await page.locator('.social-connections').count(),0,'the old inline connections block is removed');
 await connectionsHit;
 holdConnections=false;releaseConnections?.();
 await page.locator('.social-connections-page').getByRole('heading',{name:'Followers',exact:true}).waitFor();
 await page.getByText('12 followers',{exact:true}).waitFor();
 assert.equal(await page.locator('.social-connections-page').getByRole('button',{name:'Back to profile',exact:true}).count(),1);
 assert.equal(await page.locator('.social-connections-page').getByRole('button',{name:'Close',exact:true}).count(),0);
 const searchFollowers=page.getByLabel('Search followers',{exact:true});
 await searchFollowers.waitFor();
 const adaRow=page.locator('.social-connection-row').filter({hasText:'Ada Fixer'});
 await adaRow.waitFor();
 assert.equal(await adaRow.getByText('@ada_fixer',{exact:true}).isVisible(),true);
 assert.ok((await adaRow.textContent()).includes('Lagos, Nigeria'),'rows show visibility-safe public state/location');
 assert.equal(await adaRow.getByRole('button',{name:'Following',exact:true}).count(),1);
 const bolaRow=page.locator('.social-connection-row').filter({hasText:'Bola Trader'});
 await bolaRow.getByText('Abeokuta, Ogun',{exact:true}).waitFor();
 const selfRow=page.locator('.social-connection-row').filter({hasText:'Ayo Member'});
 assert.equal(await selfRow.getByText('You',{exact:true}).count(),1);
 assert.equal(await selfRow.getByRole('button',{name:/Follow/}).count(),0,'own row has no follow toggle');
 await bolaRow.getByRole('button',{name:'Follow',exact:true}).click();
 await bolaRow.getByRole('button',{name:'Following',exact:true}).waitFor();
 assert.equal(connectionFollowCalls.at(-1).userId,'20000000-0000-4000-8000-000000000003');
 assert.equal(connectionFollowCalls.at(-1).following,true);
 connectionFollowFailure=true;
 await bolaRow.getByRole('button',{name:'Following',exact:true}).click();
 await page.locator('.social-connections-page .social-post-inline-error').filter({hasText:"Couldn't update the follow. Try again."}).waitFor();
 await bolaRow.getByRole('button',{name:'Following',exact:true}).waitFor();
 connectionFollowFailure=false;
 for(const width of [320,360,390,412]){
  await page.setViewportSize({width,height:844});
  const connectionLayout=await page.evaluate(()=>{
   const pageEl=document.querySelector('.social-connections-page'),row=document.querySelector('.social-connection-row'),main=row?.querySelector('.social-connection-main'),follow=row?.querySelector('.social-connection-follow'),search=document.querySelector('.social-connections-search');
   if(!pageEl||!row||!main||!follow||!search)return null;
   const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
   const mainBox=box(main),followBox=box(follow);
   return {fits:pageEl.getBoundingClientRect().right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,rowFits:row.getBoundingClientRect().right<=pageEl.getBoundingClientRect().right,followAfterMain:mainBox.right<=followBox.left+1,searchFits:search.getBoundingClientRect().right<=pageEl.getBoundingClientRect().right,touchTarget:followBox.bottom-followBox.top>=32};
  });
  assert.ok(connectionLayout&&connectionLayout.fits&&connectionLayout.rowFits&&connectionLayout.followAfterMain&&connectionLayout.searchFits&&connectionLayout.touchTarget,`Followers layout must fit at ${width}px: ${JSON.stringify(connectionLayout)}`);
 }
 await page.setViewportSize({width:390,height:844});
 await searchFollowers.fill('@ada');
 await page.locator('.social-connection-row').first().waitFor();
 assert.equal(await page.locator('.social-connection-row').count(),1);
 assert.ok((await page.locator('.social-connection-row').textContent()).includes('Ada Fixer'));
 await searchFollowers.fill('zzzz');
 await page.getByText('No people match your search.',{exact:true}).waitFor();
 await page.locator('.social-connections-state').getByRole('button',{name:'Show all',exact:true}).click();
 assert.equal(await page.locator('.social-connection-row').count(),3);
 // Offline keeps the loaded list visible and disables follow changes.
 await page.context().setOffline(true);
 const connectionsOffline=page.locator('.social-connections-page .social-feedback').filter({hasText:"You're offline. Check your connection."});
 await connectionsOffline.waitFor();
 assert.equal(await bolaRow.getByRole('button',{name:'Following',exact:true}).isDisabled(),true);
 await page.context().setOffline(false);
 await connectionsOffline.waitFor({state:'detached'});
 // Android/system Back returns from the connection list to the profile.
 await page.evaluate(()=>window.history.back());
 await page.locator('.social-profile-card').getByRole('heading',{name:'Ayo Member',exact:true}).waitFor();
 assert.equal(await page.locator('.social-connections-page').count(),0,'system Back returns from Followers to the profile');
 await page.locator('.social-profile-stats').getByRole('button',{name:/Followers/}).click();
 await page.locator('.social-connection-row').filter({hasText:'Ada Fixer'}).waitFor();
 // Error state is retryable and Following opens its own destination.
 await page.locator('.social-connections-page').getByRole('button',{name:'Back to profile',exact:true}).click();
 await page.locator('.social-profile-card').getByRole('heading',{name:'Ayo Member',exact:true}).waitFor();
 connectionsFailure=true;
 await page.locator('.social-profile-stats').getByRole('button',{name:/Following/}).click();
 await page.locator('.social-connections-page').getByRole('heading',{name:'Following',exact:true}).waitFor();
 await page.getByText("Couldn't load following. Try again.",{exact:true}).waitFor();
 connectionsFailure=false;
 await page.locator('.social-connections-page').getByRole('button',{name:'Try again',exact:true}).click();
 const chidiRow=page.locator('.social-connection-row').filter({hasText:'Chidi Builder'});
 await chidiRow.waitFor();
 await page.getByLabel('Search following',{exact:true}).waitFor();
 await page.getByText('5 following',{exact:true}).waitFor();
 await page.locator('.social-connections-page').getByRole('button',{name:'Back to profile',exact:true}).click();
 // Empty state and no extra profile reload.
 connectionsEmpty=true;
 await page.locator('.social-profile-stats').getByRole('button',{name:/Followers/}).click();
 await page.getByText('No followers to show yet.',{exact:true}).waitFor();
 connectionsEmpty=false;
 await page.locator('.social-connections-page').getByRole('button',{name:'Back to profile',exact:true}).click();
 assert.equal(profileReads,1,'opening Followers and Following does not reload the profile');
 // Tapping a row opens that member's profile.
 await page.locator('.social-profile-stats').getByRole('button',{name:/Followers/}).click();
 await page.locator('.social-connection-row').filter({hasText:'Ada Fixer'}).locator('.social-connection-main').click();
 await page.getByRole('heading',{name:'Ada Fixer',exact:true}).waitFor();
 assert.equal(await page.locator('.social-profile-card').count(),1);
 assert.equal(await page.evaluate(()=>Boolean(window.history.state?.socialConnections)),false,'opening a member profile leaves the connection-list history entry');
 assert.ok(connectionListCalls.some(call=>call.userId===user.id&&call.kind==='followers'),'Followers loads with the profile identifier and list kind');
 assert.ok(connectionListCalls.some(call=>call.userId===user.id&&call.kind==='following'),'Following loads with the profile identifier and list kind');
 assert.ok(connectionsCalls>=5&&calls.includes('set_user_follow'));

 await page.locator('.social-profile-card').getByRole('button',{name:'Back to feed',exact:true}).click();
 await page.locator('.social-post-card .social-author').first().click();
 await page.getByRole('heading',{name:'Ada Fixer',exact:true}).waitFor();
 await page.locator('.social-post-card').first().waitFor();
 const postActionContrast=await page.evaluate(()=>{
  const channels=value=>(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
  const luminance=rgb=>{const c=rgb.map(v=>{const n=v/255;return n<=0.03928?n/12.92:((n+0.055)/1.055)**2.4;});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];};
  const ratio=(a,b)=>{const one=luminance(a),two=luminance(b);return (Math.max(one,two)+0.05)/(Math.min(one,two)+0.05);};
  const card=document.querySelector('.social-post-card');
  if(!card)return null;
  const background=channels(getComputedStyle(card).backgroundColor);
  return [...card.querySelectorAll('.social-post-actions button')].filter(button=>!button.disabled).map(button=>{
   const style=getComputedStyle(button);
   return {label:button.textContent.trim(),contrast:ratio(channels(style.color),background),weight:Number(style.fontWeight),opacity:Number(style.opacity)};
  });
 });
 assert.ok(postActionContrast&&postActionContrast.length===4&&['Like · 2','Reply · 3','Share','Save'].every(label=>postActionContrast.some(item=>item.label===label)),`Post actions keep their readable labels when counts exist: ${JSON.stringify(postActionContrast)}`);
 assert.ok(postActionContrast.every(item=>item.contrast>=4.5&&item.weight>=600&&item.opacity===1),`Enabled Like/Reply/Share/Save actions need readable contrast and weight with counts: ${JSON.stringify(postActionContrast)}`);
 assert.equal(await page.locator('.social-profile-member-since').innerText(),'Member since Oct 2026');
 for(const width of [320,360,390,412,1440]){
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
