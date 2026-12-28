import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {setupAuth} from './helpers/navigation.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const backend=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 const user={id:'10000000-0000-4000-8000-000000000001',email:'nav@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),factors:[]};
 await context.addInitScript(()=>localStorage.setItem('signal:introduction:v1','done'));
 await context.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await context.route(`${backend}/**`,async route=>{
  const req=route.request(),url=new URL(req.url()),b=req.postData()&&req.headers()['content-type']?.includes('application/json')?JSON.parse(req.postData()):{};let data={data:[]},status=200;
  if(url.pathname.endsWith('/device-access'))data={verified:true};
  else if(url.pathname.endsWith('/auth/v1/user'))data=user;
  else if(url.pathname.endsWith('/product-api')){
   if(b.action==='get_account_access')data={data:{roles:['requester'],aal:'aal1'}};
   else if(b.action==='get_my_age_status')data={data:{adultVerified:true}};
   else if(b.action==='get_my_community_occupation_access')data={data:{eligible:false,occupation:null,category:null,requests:[]}};
   else if(b.action==='get_notification_settings')data={data:{deviceEnabled:false,categories:{account:true,activity:true,messages:true,reminders:true}}};
   else if(b.action==='get_profile_details')data={data:{displayName:'Fixture member',username:'fixture',bio:'',visibility:{},locationPermission:false,hasPhoto:false}};
   else data={data:{}};
  }else if(url.pathname.endsWith('/public-feed'))data={data:[]};
  else if(url.pathname.endsWith('/messaging-api'))data={data:{}};
  else if(url.pathname.includes('/rest/v1/'))data=[];
  await route.fulfill({status,json:data});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://localhost/#account');
 await setupAuth(page,'user');
 await page.locator('#boot-splash').waitFor({state:'detached'});
 const nav=page.locator('.mobile-nav');
 const measure=label=>page.evaluate(label=>{
  const nav=document.querySelector('.mobile-nav'),main=document.querySelector('.main-content');
  if(!nav||!main)return null;
  const navBox=nav.getBoundingClientRect(),style=getComputedStyle(nav),mainStyle=getComputedStyle(main);
  const buttons=[...nav.querySelectorAll('button')];
  const target=buttons.find(button=>(button.getAttribute('aria-label')||button.textContent?.trim())===label);
  const active=buttons.find(button=>button.getAttribute('aria-current')==='page');
  const targetBox=target?.getBoundingClientRect();
  return {
   viewportHeight:innerHeight,
   navTop:navBox.top,
   navBottom:navBox.bottom,
   navHeight:navBox.height,
   navPosition:style.position,
   navPaddingBottom:parseFloat(style.paddingBottom),
   navZIndex:Number(style.zIndex),
   mainPaddingBottom:parseFloat(mainStyle.paddingBottom),
   buttonBottom:targetBox?targetBox.bottom:null,
   buttonHeight:targetBox?targetBox.height:null,
   activeLabel:active?(active.getAttribute('aria-label')||active.textContent?.trim()):null,
   drawsAboveNav:buttons.every(button=>button.getBoundingClientRect().height>=43),
  };
 },label);
 const expectFlush=async(label,inset)=>{
  const m=await measure(label);
  assert.ok(m,`${label}: mobile navigation must be present`);
  assert.equal(m.navPosition,'fixed');
  assert.ok(Math.abs(m.navBottom-m.viewportHeight)<=1,`${label}: bottom navigation must sit flush with the viewport bottom: ${JSON.stringify(m)}`);
  assert.ok(Math.abs(m.navHeight-(56+inset))<=1.25,`${label}: navigation height must be bar height plus bottom inset: ${JSON.stringify(m)}`);
  assert.ok(Math.abs(m.navPaddingBottom-(6+inset))<=1,`${label}: navigation padding must include the bottom inset without duplicating it: ${JSON.stringify(m)}`);
  assert.ok(m.mainPaddingBottom>=m.navHeight+15,`${label}: scroll padding must reserve the actual navigation height plus spacing: ${JSON.stringify(m)}`);
  assert.ok(m.buttonBottom!==null&&m.buttonBottom<=m.viewportHeight-inset+0.5,`${label}: navigation controls must stay above the system inset: ${JSON.stringify(m)}`);
  assert.ok(m.buttonHeight>=43,`${label}: navigation controls keep a 44px touch target: ${JSON.stringify(m)}`);
  assert.ok(m.drawsAboveNav,`${label}: all five destinations remain reachable`);
 };
 await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','0px'));
 for(const [label,heading] of [['Home','Home'],['Social','Social'],['Services','Local services'],['Communities','Communities']]){
  await nav.getByRole('button',{name:label,exact:true}).click();
  await page.getByRole('heading',{name:heading,exact:true}).first().waitFor();
  await expectFlush(label,0);
  assert.equal((await measure(label)).activeLabel,label,`${label}: active navigation item is marked`);
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','24px'));
  await expectFlush(label,24);
  const m=await measure(label);
  assert.ok(Math.abs(m.navTop-(m.viewportHeight-80))<=1.25,`${label}: navigation must lift its surface by the inset at the bottom edge: ${JSON.stringify(m)}`);
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','0px'));
 }
 await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','24px'));
 const more=nav.getByRole('button',{name:'More navigation options',exact:true});
 await more.click();
 await page.locator('#primary-navigation').waitFor({state:'visible'});
 assert.equal(await more.getAttribute('aria-expanded'),'true');
 const drawer=await page.evaluate(()=>{
  const sidebar=document.querySelector('#primary-navigation'),nav=document.querySelector('.mobile-nav');
  const sidebarBox=sidebar.getBoundingClientRect(),navBox=nav.getBoundingClientRect();
  return {paddingBottom:parseFloat(getComputedStyle(sidebar).paddingBottom),sidebarRight:sidebarBox.right,viewable:sidebarBox.height>0,navBottom:navBox.bottom,viewportHeight:innerHeight,viewportWidth:innerWidth};
 });
 assert.ok(drawer.viewable&&drawer.paddingBottom>=23.5&&drawer.sidebarRight<=drawer.viewportWidth,`More drawer must respect the bottom inset and stay on screen: ${JSON.stringify(drawer)}`);
 assert.ok(Math.abs(drawer.navBottom-drawer.viewportHeight)<=1,'More must not move or hide the fixed bottom navigation');
 await page.locator('.menu-button').click();
 await page.locator('.mobile-menu-backdrop').waitFor({state:'detached'});
 await page.locator('#primary-navigation').waitFor({state:'hidden'});
 await page.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-bottom','0px'));
 assert.deepEqual(errors,[],`No page errors during bottom navigation: ${JSON.stringify(errors)}`);
 console.log('Bottom navigation browser checks passed: Home, Social, Services, Communities and More stay flush with the viewport edge, respect injected bottom safe-area insets once, reserve matching scroll padding and keep 44px touch targets. All backend responses are fixtures.');
} finally {await browser.close();}
