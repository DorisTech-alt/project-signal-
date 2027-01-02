import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {setupAuth, navigateTo} from './helpers/navigation.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const backend=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://localhost'});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'interact@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 const date=new Date().toISOString();
 const mediaId='70000000-0000-4000-8000-000000000011';
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5O0AAAAASUVORK5CYII=';
 const authorIds=['20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000006'];
 const posts=[
  {id:'71000000-0000-4000-8000-000000000001',author_id:authorIds[0],author_name:'Ada Fixer',author_handle:'ada_fixer',body:'A useful update with a community photo.',media_id:mediaId,created_at:date,edited_at:null,like_count:0,comment_count:0,liked_by_me:false,saved_by_me:false},
  ...authorIds.slice(1).map((authorId,index)=>({id:`71000000-0000-4000-8000-00000000000${index+2}`,author_id:authorId,author_name:`Fixture author ${index+2}`,author_handle:`fixture_${index+2}`,body:`Useful community update number ${index+2} from a local member.`,media_id:null,created_at:date,edited_at:null,like_count:0,comment_count:0,liked_by_me:false,saved_by_me:false})),
  {id:'71000000-0000-4000-8000-000000000006',author_id:user.id,author_name:'Fixture member',author_handle:'fixture_member',body:'My own post awaiting edits.',media_id:null,created_at:date,edited_at:null,like_count:0,comment_count:0,liked_by_me:false,saved_by_me:false},
 {id:'5f000000-0000-4000-8000-000000000002',author_id:'5f000000-0000-4000-8000-000000000001',author_name:'Project Goke Official',author_handle:'project_signal_official',body:'Welcome to Project Goke! We are building this platform to connect you with trusted local services, professional communities, student opportunities, verified news, and earn campaigns.',media_id:null,created_at:date,edited_at:null,like_count:0,comment_count:0,liked_by_me:false,saved_by_me:false},
 ];
 const adPolicy={tier:'free',every:5,max_ads:2,ads:[{id:'ad-1',sponsor_name:'Fixture Sponsor',headline:'A useful local service',body:'Learn how a reviewed local provider can help.',cta_label:'Learn more',destination_url:'https://example.invalid/fixture',label:'Sponsored'}]};
 const news=[...Array(6)].map((_,index)=>({id:`72000000-0000-4000-8000-00000000000${index+1}`,title:`Fixture news story ${index+1} with a clear headline`,body:'This fixture story has enough context for the news list.',category_key:'Community',source_url:null,status:'published',published_at:date,updated_at:date,retraction_note:null,has_photo:false,audience:'regular'}));
 const campaigns=[...Array(6)].map((_,index)=>({id:`73000000-0000-4000-8000-00000000000${index+1}`,title:`Fixture campaign ${index+1}`,description:'A fixture campaign with enough description.',campaign_type:'survey',eligibility:'Adults only please',evidence_instructions:'Submit survey evidence',reward_kobo:10000,max_participants:10,ends_at:date}));
 const showcase=[...Array(6)].map((_,index)=>({id:`81000000-0000-4000-8000-00000000000${index+1}`,sponsor_name:`Fixture Sponsor ${index+1}`,benefactor_type:'Company',item_title:'Mathematics textbooks',quantity:'40 packs',institution_name:'Ikeja Senior Grammar School',state_name:'Lagos',category:'Books and supplies',support_type:'Textbooks',target_country:'Nigeria',currency:'NGN',estimated_value_kobo:15000000,status:'approved',published_at:date,fulfilled_at:null,has_photo:false}));
 let failLike=false,failFeed=false,emptyFeed=false,adultVerified=true,failReport=false;
 let comments=[],reports=[],reportAttempts=[],likeCalls=0,saveCalls=0,commentCalls=[],editCalls=0,deleteCalls=0,muteCalls=0,hideCalls=0;
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url()),b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api')){
   if(b.action==='get_account_access')data={data:{roles:['requester'],aal:'aal1'}};
   else if(b.action==='get_my_age_status')data={data:{adultVerified}};
   else if(b.action==='get_feed_ads')data={data:adPolicy};
   else if(b.action==='set_social_post_like'){likeCalls++;if(failLike){status=503;data={error:'Like failed'};}else data={data:{liked:b.liked,like_count:b.liked?1:0}};}
   else if(b.action==='set_social_post_save'){saveCalls++;data={data:{post_id:b.postId,saved:b.saved}};}
   else if(b.action==='create_social_comment'){commentCalls.push(b);comments.push({id:`84000000-0000-4000-8000-0000000000${comments.length+10}`,post_id:b.postId,author_id:authorIds[1],parent_id:b.parentId??null,body:b.body,created_at:date,profiles:{display_name:'Fixture author 2'}});data={data:{id:'84000000-0000-4000-8000-000000000009',post_id:b.postId,parent_id:b.parentId??null}};}
   else if(b.action==='get_social_comments')data={data:comments};
   else if(b.action==='update_social_post'){editCalls++;data={data:{id:b.postId,body:b.body,edited_at:date}};}
   else if(b.action==='delete_social_post'){deleteCalls++;data={data:{id:b.postId,status:'removed'}};}
   else if(b.action==='set_social_author_mute'){muteCalls++;data={data:{author_id:b.userId,muted:b.muted}};}
   else if(b.action==='set_social_post_hide'){hideCalls++;data={data:{post_id:b.postId,hidden:b.hidden}};}
   else data={data:{}};
  }else if(url.pathname.endsWith('/public-feed')){
   if(b.feed==='social_post_feed'){if(failFeed){status=503;data={error:'Feed unavailable'};}else if(emptyFeed)data={data:[]};else data={data:posts};}
   else if(b.feed==='news_feed')data={data:news};
   else if(b.feed==='funded_campaign_feed')data={data:campaigns};
   else if(b.feed==='sponsor_showcase_feed')data={data:showcase};
  }else if(url.pathname.endsWith('/submit-report')){
   reportAttempts.push(b);
   if(failReport){await new Promise(resolve=>setTimeout(resolve,80));status=503;data={error:"Couldn't send your report. Try again."};}
   else{reports.push(b);data={persisted:true,data:{report_id:'85000000-0000-4000-8000-000000000001',status:'open',case_id:'86000000-0000-4000-8000-000000000001'}};}
  }
  else if(url.pathname.endsWith('/messaging-api')){if(b.action==='read_social_media')data={data:{url:png}};else data={data:{}};}
  else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://localhost/#account');
 await setupAuth(page,'user');
 await navigateTo(page,'social');
 await page.getByRole('button',{name:'Like',exact:true}).first().waitFor();
 assert.equal(await page.locator('.social-shell > h2').count(),0,'Social reuses the page heading instead of rendering a duplicate title');

 // Enabled post actions use readable ink contrast on the card surface.
 const actionContrast=await page.evaluate(()=>{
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
 assert.ok(actionContrast&&actionContrast.length>=4&&actionContrast.every(item=>item.contrast>=4.5&&item.weight>=600&&item.opacity===1),`Enabled Like/Reply/Share/Save actions need readable contrast and weight: ${JSON.stringify(actionContrast)}`);

 // Compact Social header: tabs and actions share one row at every width, and the old footnote is gone.
 assert.equal(await page.locator('.social-footnote').count(),0,'Social drops the service-listing footnote');
 assert.equal(await page.getByText('Business updates are separate from reviewed service listings.',{exact:true}).count(),0,'Social footnote copy is removed');
 for(const width of [320,360,390,1440]){
  await page.setViewportSize({width,height:844});
  const toolbar=await page.evaluate(()=>{
   const bar=document.querySelector('.social-toolbar'),tabs=document.querySelector('.social-feed-tabs'),actions=document.querySelector('.social-toolbar-actions'),heading=document.querySelector('.page-heading');
   if(!bar||!tabs||!actions)return null;
   const barBox=bar.getBoundingClientRect(),tabBox=tabs.getBoundingClientRect(),actionBox=actions.getBoundingClientRect();
   const tabButtons=[...tabs.querySelectorAll('button')];
   const tabButtonBoxes=tabButtons.map(button=>button.getBoundingClientRect());
   const lastTabRight=Math.max(...tabButtonBoxes.map(box=>box.right));
   const firstTabLeft=Math.min(...tabButtonBoxes.map(box=>box.left));
   const buttonHeights=[...actions.querySelectorAll('button')].map(button=>button.getBoundingClientRect().height);
   const headingBox=heading?heading.getBoundingClientRect():null;
   return {sameRow:tabBox.right<=actionBox.left+1&&lastTabRight<=actionBox.left+1&&firstTabLeft>=tabBox.left-1&&Math.abs((tabBox.top+tabBox.height/2)-(actionBox.top+actionBox.height/2))<=2,tabsVisible:tabButtons.length===2&&tabButtonBoxes.every(box=>box.width>0&&box.right<=tabBox.right+1),toolbarHeight:barBox.height,buttonMax:Math.max(...buttonHeights),fits:barBox.left>=-1&&barBox.right<=innerWidth+1,headingGap:headingBox?barBox.top-headingBox.bottom:null};
  });
  assert.ok(toolbar&&toolbar.sameRow&&toolbar.tabsVisible&&toolbar.toolbarHeight<=48&&toolbar.buttonMax<=40&&toolbar.fits,`Social toolbar must keep both tabs fully visible in one compact row at ${width}px: ${JSON.stringify(toolbar)}`);
  assert.ok(toolbar&&toolbar.headingGap!==null&&toolbar.headingGap<=14,`The Social heading must sit close above the toolbar controls, without a large white gap: ${JSON.stringify(toolbar)}`);
 }
 await page.setViewportSize({width:390,height:844});

 // Verification notice renders as a compact inline chip only while unverified.
 adultVerified=false;
 await page.getByRole('button',{name:'Refresh social feed'}).click();
 const notice=page.locator('.social-notice');
 await notice.waitFor();
 assert.equal(await notice.textContent(),'Verify your account to post, like, reply or follow.');
 const disabledActions=await page.evaluate(()=>{
  const card=document.querySelector('.social-post-card');
  if(!card)return null;
  return Object.fromEntries([...card.querySelectorAll('.social-post-actions button')].map(button=>{
   const label=button.textContent.trim().replace(/ · .*/,''),style=getComputedStyle(button);
   return [label,{disabled:button.disabled,opacity:Number(style.opacity),background:style.backgroundColor}];
  }));
 });
 assert.ok(disabledActions&&disabledActions.Like.disabled&&disabledActions.Reply.disabled&&disabledActions.Save.disabled&&!disabledActions.Share.disabled,'verification gating disables Like, Reply and Save but leaves Share available');
 assert.ok(disabledActions.Like.opacity<=0.6&&disabledActions.Like.opacity<disabledActions.Share.opacity,'disabled post actions look clearly distinct from enabled ones');
 const noticeLayout=await notice.evaluate(element=>{
  const style=getComputedStyle(element),box=element.getBoundingClientRect(),shell=document.querySelector('.social-shell').getBoundingClientRect();
  return {display:style.display,radius:parseFloat(style.borderRadius),width:box.width,height:box.height,shellWidth:shell.width};
 });
 assert.ok((noticeLayout.display==='inline-flex'||noticeLayout.display==='flex')&&noticeLayout.radius>=18&&noticeLayout.width<noticeLayout.shellWidth*0.9&&noticeLayout.height<=32,`Verification notice must be a compact inline chip: ${JSON.stringify(noticeLayout)}`);
 adultVerified=true;
 await page.getByRole('button',{name:'Refresh social feed'}).click();
 await notice.waitFor({state:'detached'});

 // Sponsored card sits between the fifth and sixth organic posts, visibly labelled.
 const feedOrder=async selector=>page.evaluate(root=>[...document.querySelector(root).children].map(el=>el.className),selector);
 await page.locator('.sponsored-feed-card').waitFor();
 const socialOrder=await feedOrder('.social-feed');
 assert.equal(socialOrder.filter(c=>c.includes('social-post-card')).length,7,'seven organic posts render including the official welcome post');
 assert.equal(socialOrder.indexOf('sponsored-feed-card'),5,'the sponsored card follows the fifth organic post');
 assert.equal(await page.locator('.sponsored-feed-label').textContent(),'Sponsored','the ad card carries its visible label');
 assert.equal(await page.locator('.sponsored-feed-cta').getAttribute('href'),'https://example.invalid/fixture');

 // Full-screen viewer: open, zoom, escape.
 await page.getByRole('button',{name:'View photo',exact:true}).click();
 await page.getByRole('img',{name:'Shared photo',exact:true}).waitFor();
 await page.getByRole('button',{name:'Open shared photo full screen'}).click();
 await page.locator('.photo-viewer').waitFor();
 await page.getByRole('button',{name:'Zoom in'}).click();
 assert.ok((await page.locator('.photo-viewer-image').getAttribute('style')).includes('scale(1.25'),'zoom in scales the photo');
 await page.getByRole('button',{name:'Reset zoom'}).click();
 await page.keyboard.press('Escape');
 await page.locator('.photo-viewer').waitFor({state:'detached'});

 // Optimistic like with server failure reverting inline.
 const firstCard=page.locator('.social-post-card').first();
 await firstCard.getByRole('button',{name:'Like',exact:true}).click();
 await firstCard.getByRole('button',{name:'Liked · 1',exact:true}).waitFor();
 failLike=true;
 await firstCard.getByRole('button',{name:'Liked · 1',exact:true}).click();
 await firstCard.getByText("Couldn't like. Try again.",{exact:true}).waitFor();
 await firstCard.getByRole('button',{name:'Liked · 1',exact:true}).waitFor();
 failLike=false;
 await firstCard.getByRole('button',{name:'Liked · 1',exact:true}).click();
 await firstCard.getByRole('button',{name:'Like',exact:true}).waitFor();
 await firstCard.getByText("Couldn't like. Try again.",{exact:true}).waitFor({state:'detached'});

 // Save toggles through the save RPC.
 await firstCard.getByRole('button',{name:'Save',exact:true}).click();
 await firstCard.getByRole('button',{name:'Saved',exact:true}).waitFor();
 assert.equal(saveCalls,1);

 // Reply sheet: original post context, composer and nested reply.
 await firstCard.getByRole('button',{name:/^Reply/}).click();
 const sheet=page.locator('.social-sheet');
 await sheet.waitFor();
 assert.equal(await sheet.getAttribute('aria-label'),'Replies');
 await sheet.getByLabel('Write a reply').fill('Useful tip, thanks.');
 await sheet.locator('.social-sheet-form').getByRole('button',{name:'Reply',exact:true}).click();
 await sheet.getByText('Useful tip, thanks.',{exact:true}).waitFor();
 await sheet.locator('.social-comment-actions').getByRole('button',{name:'Reply',exact:true}).click();
 await sheet.locator('.social-comment-reply input').fill('Replying to the tip.');
 await sheet.locator('.social-comment-reply').getByRole('button',{name:'Reply',exact:true}).click();
 await sheet.getByText('Replying to the tip.',{exact:true}).waitFor();
 assert.equal(commentCalls.length,2,'comment and reply both go through the comment RPC');
 assert.ok(!commentCalls[0].parentId,'top-level comments carry no parent');
 assert.ok(commentCalls[1].parentId,'nested replies carry the parent comment id');
 await page.keyboard.press('Escape');
 await sheet.waitFor({state:'detached'});

 // Report a reply through the moderation intake.
 await firstCard.getByRole('button',{name:/^Reply/}).click();
 await sheet.waitFor();
 await sheet.locator('.social-comment-actions').getByRole('button',{name:'Report',exact:true}).click();
 await sheet.getByText('Why are you reporting this reply?').waitFor();
 await sheet.getByRole('button',{name:'Send report',exact:true}).click();
 await page.getByText('Thanks. Your report has been sent to the review team.').waitFor();
 assert.equal(reports.at(-1).targetType,'social_comment');
 await page.keyboard.press('Escape');
 await sheet.waitFor({state:'detached'});

 // Edit and delete an own post while the full feed is still on screen.
 const ownCard=page.locator('#social-post-71000000-0000-4000-8000-000000000006');
 await ownCard.evaluate(el=>el.scrollIntoView({block:'center'}));
 await ownCard.locator('.social-post-menu-button').click();
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.locator('.social-post-edit textarea').fill('My own post, now edited.');
 await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await page.getByText('Post updated.',{exact:true}).waitFor();
 assert.equal(editCalls,1);
 await ownCard.locator('.social-post-menu-button').click();
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.locator('.social-post-delete').getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByText('Post deleted.',{exact:true}).waitFor();
 assert.equal(deleteCalls,1);

 // Copy link and mute/hide from the overflow menu.
 const secondCard=page.locator('.social-post-card').nth(1);
 await secondCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Copy link',exact:true}).click();
 await page.getByText('Link copied',{exact:true}).waitFor();
 await secondCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Mute author',exact:true}).click();
 await page.getByText('You won’t see posts from this member.').waitFor();
 assert.equal((await page.locator('.social-post-card').count()),5,'muted author posts leave the feed while the official welcome post remains');
 const thirdCard=page.locator('.social-post-card').nth(2);
 await thirdCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Hide post',exact:true}).click();
 await page.getByText('This post is hidden from your feed.').waitFor();
 assert.equal((await page.locator('.social-post-card').count()),4);

 // The official welcome post keeps member interactions but never own-edit/delete.
 const officialCard=page.locator('#social-post-5f000000-0000-4000-8000-000000000002');
 await officialCard.evaluate(el=>el.scrollIntoView({block:'center'}));
 assert.ok(((await officialCard.getAttribute('class'))||'').includes('official-welcome-card'),'the official post renders with its branded card class');
 assert.equal(await officialCard.locator('.official-welcome-art').count(),1,'the official post renders the branded fallback art, never a broken image');
 assert.equal(await officialCard.locator('img').count(),0,'the official fallback renders no image element at all');
 assert.ok((await officialCard.textContent()).includes('Project Goke Official'),'the official post shows its fixed author name');
 await officialCard.getByRole('button',{name:'Post options'}).click();
 assert.equal(await page.getByRole('button',{name:'Edit',exact:true}).count(),0,'the official post never exposes edit');
 assert.equal(await page.getByRole('button',{name:'Delete',exact:true}).count(),0,'the official post never exposes delete');
 assert.equal(await page.getByRole('button',{name:'Report',exact:true}).count(),1,'the official post keeps the report action');
 await page.keyboard.press('Escape');
 await officialCard.getByRole('button',{name:'Like',exact:true}).click();
 await officialCard.getByRole('button',{name:'Liked · 1',exact:true}).waitFor();
 await officialCard.getByRole('button',{name:'Save',exact:true}).click();
 await officialCard.getByRole('button',{name:'Saved',exact:true}).waitFor();
 await officialCard.getByRole('button',{name:/^Reply/}).click();
 await sheet.waitFor();
 await sheet.getByLabel('Write a reply').fill('Welcome, team.');
 await sheet.locator('.social-sheet-form').getByRole('button',{name:'Reply',exact:true}).click();
 await sheet.getByText('Welcome, team.',{exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await sheet.waitFor({state:'detached'});
 await officialCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Report',exact:true}).click();
 const reportSheet=page.locator('.social-report-sheet');
 await reportSheet.waitFor();
 assert.equal(await reportSheet.getAttribute('role'),'dialog');
 assert.equal(await reportSheet.getAttribute('aria-label'),'Report post');
 assert.ok(await reportSheet.getByText('Report post',{exact:true}).isVisible(),'report sheet shows its title');
 assert.equal(await officialCard.locator('.social-report-form').count(),0,'post reporting never renders inline inside the feed card');
 assert.equal(await page.locator('.social-post-card .social-report-form').count(),0,'no feed card contains an inline report form');
 assert.deepEqual(await reportSheet.locator('select option').allTextContents(),['Spam','Harassment','Impersonation','Scam/Fraud','Misleading','Inappropriate','Other']);
 assert.equal(await reportSheet.getByText('Why are you reporting this post?').isVisible(),true);
 await page.keyboard.press('Escape');
 await reportSheet.waitFor({state:'detached'});
 await officialCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Report',exact:true}).click();
 await reportSheet.waitFor();
 await reportSheet.getByRole('button',{name:'Cancel',exact:true}).click();
 await reportSheet.waitFor({state:'detached'});
 await officialCard.getByRole('button',{name:'Post options'}).click();
 await page.getByRole('button',{name:'Report',exact:true}).click();
 await reportSheet.waitFor();
 failReport=true;
 for(const [choice,expectedCode] of [['spam','spam'],['harassment','harassment'],['impersonation','privacy'],['scam','safety'],['misleading','misleading_terms'],['inappropriate','other'],['other','other']]){
  await reportSheet.locator('select').selectOption(choice);
  const before=reportAttempts.length;
  await reportSheet.getByRole('button',{name:'Send report',exact:true}).click();
  await reportSheet.getByRole('button',{name:'Sending…',exact:true}).waitFor();
  await reportSheet.getByRole('alert').filter({hasText:"Couldn't send your report. Try again."}).waitFor();
  assert.equal(reportAttempts.length,before+1,`report reason ${choice} submits once`);
  assert.equal(reportAttempts.at(-1).targetType,'social_post');
  assert.equal(reportAttempts.at(-1).reasonCode,expectedCode,`${choice} maps to ${expectedCode}`);
 }
 assert.equal(await reportSheet.count(),1,'report sheet stays open after a failed submission');
 failReport=false;
 await reportSheet.locator('select').selectOption('scam');
 await reportSheet.getByLabel('Report details (optional)').fill('This asks for an upfront fee.');
 await reportSheet.getByRole('button',{name:'Send report',exact:true}).click();
 await page.getByText('Thanks. Your report has been sent to the review team.').waitFor();
 await reportSheet.waitFor({state:'detached'});
 assert.equal(reports.at(-1).targetType,'social_post');
 assert.equal(reports.at(-1).targetId,'5f000000-0000-4000-8000-000000000002');
 assert.equal(reports.at(-1).reasonCode,'safety');
 assert.equal(reports.at(-1).details,'This asks for an upfront fee.');

 // Verified members can share the official post; without a native share sheet it copies the deep link.
 await page.evaluate(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});return navigator.clipboard.writeText('');});
 await officialCard.getByRole('button',{name:'Share',exact:true}).click();
 await page.getByText('Link copied',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://localhost/?post=5f000000-0000-4000-8000-000000000002#social','Share copies the official post deep link');

 // Offline: cached posts stay visible and actions disable.
 await page.context().setOffline(true);
 await page.locator('.social-feedback').filter({hasText:"You're offline. Check your connection."}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Like',exact:true}).first().isDisabled(),true);
 await page.context().setOffline(false);
 await page.locator('.social-feedback').filter({hasText:"You're offline. Check your connection."}).waitFor({state:'detached'});

 // Error keeps the feed and offers a retry; empty state offers refresh.
 failFeed=true;
 await page.getByRole('button',{name:'Refresh social feed'}).click();
 await page.locator('.social-feedback').filter({hasText:"Couldn't load posts. Try again."}).waitFor();
 failFeed=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.locator('.social-post-card').first().waitFor();
 emptyFeed=true;
 await page.getByRole('button',{name:'Refresh social feed'}).click();
 await page.getByText('No posts to show.',{exact:true}).waitFor();
 emptyFeed=false;
 await page.getByRole('button',{name:'Refresh',exact:true}).click();
 await page.locator('.social-post-card').first().waitFor();

 // Following keeps a compact empty state and offers Explore Discover.
 await page.locator('.social-feed-tabs').getByRole('button',{name:'Following',exact:true}).click();
 await page.getByText('No posts from people you follow yet',{exact:true}).waitFor();
 assert.equal(await page.locator('.social-state .text-button').count(),1,'Following empty state has one compact action');
 const stateHeight=await page.locator('.social-state').evaluate(element=>element.getBoundingClientRect().height);
 assert.ok(stateHeight<=180,`Following empty state must stay compact: ${stateHeight}px`);
 await page.getByRole('button',{name:'Explore Discover',exact:true}).click();
 await page.locator('.social-post-card').first().waitFor();

 // News and Earn browse lists carry ads; their detail screens stay ad-free.
 await navigateTo(page,'news');
 await page.locator('.sponsored-feed-card').waitFor();
 const newsOrder=await feedOrder('.news-story-grid');
 assert.equal(newsOrder.indexOf('sponsored-feed-card'),5,'the news ad follows the fifth story');
 await page.getByRole('button',{name:'Read story'}).first().click();
 await page.locator('.news-detail-shell').waitFor();
 assert.equal(await page.locator('.sponsored-feed-card').count(),0,'story detail screens show no ads');
 await page.getByRole('button',{name:'All stories'}).click();
 await page.locator('.sponsored-feed-card').waitFor();

 await navigateTo(page,'earn');
 await page.locator('.sponsored-feed-card').waitFor();
 const earnOrder=await feedOrder('.earn-campaigns .product-workspace-grid');
 assert.equal(earnOrder.indexOf('sponsored-feed-card'),5,'the earn ad follows the fifth campaign');
 await page.getByRole('button',{name:'View campaign'}).first().click();
 await page.locator('.earn-detail-shell').waitFor();
 assert.equal(await page.locator('.sponsored-feed-card').count(),0,'campaign detail screens show no ads');
 await page.getByRole('button',{name:'All campaigns'}).click();

 // The APK contains only verified contributions and the link to the sponsor site.
 await navigateTo(page,'sponsor');
 await page.locator('.sponsor-showcase-card').first().waitFor();
 assert.equal(await page.locator('.sponsor-showcase-card').count(),showcase.length);
 assert.equal(await page.locator('.sponsored-feed-card, .sponsor-workspace').count(),0);
 assert.equal(await page.getByRole('tab',{name:'My Sponsor Space'}).count(),0);
 assert.ok(await page.getByRole('link',{name:'Become a sponsor'}).isVisible());
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`APK overflow at ${width}px`);}

 // Exercise ad placement and the private workspace against the independent sponsor build.
 const portal=fileURLToPath(new URL('../web/sponsor/dist/',import.meta.url));
 await page.route('https://localhost/**',route=>{
  const pathname=new URL(route.request().url()).pathname;
  return route.fulfill({path:path.resolve(portal,'.'+(pathname==='/'?'/index.html':pathname))});
 });
 await page.reload();
 await page.getByRole('button',{name:'Sign out',exact:true}).waitFor();
 await page.locator('.sponsored-feed-card').waitFor();
 const sponsorOrder=await feedOrder('.sponsor-showcase-grid');
 assert.equal(sponsorOrder.indexOf('sponsored-feed-card'),5,'the showcase ad follows the fifth contribution');
 await page.getByRole('tab',{name:'My Sponsor Space',exact:true}).click();
 assert.equal(await page.locator('.sponsored-feed-card').count(),0,'the sponsor workspace shows no ads');
 await page.getByRole('tab',{name:'Showcase',exact:true}).click();

 assert.deepEqual(reports.map(report=>report.targetType),['social_comment','social_post']);
 assert.equal(reports.at(-1).targetId,'5f000000-0000-4000-8000-000000000002','the official welcome post is reportable through the existing moderation intake');
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}px`);}
 assert.deepEqual(errors,[]);
 console.log('Social interactions browser checks passed: labelled in-feed ads between organic items on Discover, News, Earn and the Sponsor showcase with ad-free detail and workspace flows, full-screen zoomable photo viewer, optimistic like/save with inline failure copy, reply bottom sheet with nested replies, moderation reports, copy link, mute/hide, edit/delete, offline and error/empty feed states. All backend responses are fixtures.');
}finally{await browser.close();}
