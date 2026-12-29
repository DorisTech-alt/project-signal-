import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 await context.route('https://localhost/**', route => { const p = new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))}); });
 await context.route('https://*.supabase.co/**',route=>route.fulfill({json:{data:[]}}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto('https://localhost');await page.locator('#boot-splash').waitFor({state:'detached'});
 await page.getByRole('heading',{name:'Find help, close to home.',exact:true}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Welcome back',exact:true}).count(),0);
 assert.equal(await page.getByText(/workspace/i).count(),0);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Introduction overflow at ${width}`);}
 await page.setViewportSize({width:390,height:844});
 async function capture(name){if(process.env.CAPTURE_INTRO_DIR)await page.screenshot({path:path.join(process.env.CAPTURE_INTRO_DIR,name),animations:'disabled'});}
 await capture('intro-services.png');await button('Next').click();await page.getByRole('heading',{name:'Make useful connections.'}).waitFor();assert.equal(await page.locator('#intro-title').evaluate(e=>e===document.activeElement),true);
 await capture('intro-communities.png');await button('Previous introduction step').click();await page.getByRole('heading',{name:'Find help, close to home.'}).waitFor();
 await button('Step 3: Your next step').click();await page.getByRole('heading',{name:'Explore. Choose. Take part.'}).waitFor();await capture('intro-opportunities.png');
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.intro-phone').evaluate(e=>getComputedStyle(e).animationName),'none');
 await button('Create an account').click();await page.getByRole('heading',{name:'Create your account',exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('signal:introduction:v1')),'done');
 await page.reload();await page.locator('#boot-splash').waitFor({state:'detached'});await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();assert.equal(await page.getByRole('main',{name:'Welcome to Project Signal'}).count(),0);
 await button('Need help?').click();await button('Watch the introduction').click();await page.getByRole('heading',{name:'Find help, close to home.'}).waitFor();await button('Close introduction').click();await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.evaluate(()=>localStorage.removeItem('signal:introduction:v1'));await page.reload();await page.locator('#boot-splash').waitFor({state:'detached'});await button('Skip intro').click();await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.evaluate(()=>localStorage.removeItem('signal:introduction:v1'));await page.reload();await page.locator('#boot-splash').waitFor({state:'detached'});await button('Step 3: Your next step').click();await button('Already have an account? Log in').click();await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.evaluate(()=>localStorage.removeItem('signal:introduction:v1'));await page.reload();await page.locator('#boot-splash').waitFor({state:'detached'});await button('Step 3: Your next step').click();await button('Browse first').click();await page.getByRole('heading',{name:'Home',exact:true}).waitFor();await page.getByText('Find local services, communities and opportunities.',{exact:true}).waitFor();assert.equal(await page.locator('.home-header').count(),1);assert.equal(await page.locator('.page-heading').count(),0,'Home uses one compact header without the generic breadcrumb block');assert.equal(await page.locator('#page-title').count(),1,'Home keeps a single page title');assert.equal(await page.getByRole('heading',{name:'Find the help and opportunities you need.'}).count(),0);assert.equal(await page.locator('.home-summary').count(),0);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:900});
  const homeLayout=await page.evaluate(()=>{
   const grid=document.querySelector('.home-shortcuts');
   const cards=[...document.querySelectorAll('.home-shortcut')];
   if(!grid||cards.length===0)return null;
   const gridStyle=getComputedStyle(grid);
   const header=document.querySelector('.home-header'),copy=document.querySelector('.home-header-copy'),actions=document.querySelector('.home-header-actions');
   const headerBox=header?.getBoundingClientRect(),copyBox=copy?.getBoundingClientRect(),actionsBox=actions?.getBoundingClientRect();
   return {
    count:cards.length,
    columns:gridStyle.gridTemplateColumns.split(' ').filter(Boolean).length,
    header:headerBox&&copyBox&&actionsBox?{
     verticalGap:actionsBox.top-copyBox.bottom,
     copyHeight:copyBox.height,
     horizontalGap:actionsBox.left-copyBox.right,
     actionsInside:actionsBox.bottom<=headerBox.bottom+1&&actionsBox.right<=headerBox.right+1,
    }:null,
    fits:cards.every(card=>{
     const cardBox=card.getBoundingClientRect();
     const copy=card.querySelector('.home-shortcut-copy');
     const subtitle=copy?.querySelector('span');
     const arrow=card.querySelector('.home-shortcut-arrow');
     if(!copy||!subtitle||!arrow)return false;
     const copyBox=copy.getBoundingClientRect(),subtitleBox=subtitle.getBoundingClientRect(),arrowBox=arrow.getBoundingClientRect();
     const subtitleStyle=getComputedStyle(subtitle);
     return cardBox.left>=-1&&cardBox.right<=innerWidth+1&&copyBox.left>=cardBox.left-1&&copyBox.right<=arrowBox.left+1&&arrowBox.right<=cardBox.right+1&&subtitleBox.bottom<=cardBox.bottom+1&&subtitleBox.right<=cardBox.right+1&&subtitleStyle.whiteSpace!=='nowrap'&&subtitleStyle.overflow!=='hidden'&&subtitle.scrollWidth<=subtitle.clientWidth+1&&card.scrollHeight<=card.clientHeight+1;
    }),
   };
  });
  assert.ok(homeLayout&&homeLayout.count===4&&homeLayout.columns===2&&homeLayout.fits,`Home quick cards must keep two columns, wrap subtitles without clipping and keep arrows clear at ${width}px: ${JSON.stringify(homeLayout)}`);
  assert.ok(homeLayout.header&&homeLayout.header.actionsInside,`Home header actions must stay inside the header at ${width}px: ${JSON.stringify(homeLayout)}`);
  if(width<=600)assert.ok(homeLayout.header.verticalGap>=0&&homeLayout.header.verticalGap<=14&&homeLayout.header.copyHeight<=130,`Home actions must sit directly below the intro copy without a flex-basis gap at ${width}px: ${JSON.stringify(homeLayout)}`);
  else assert.ok(homeLayout.header.horizontalGap>=-1&&homeLayout.header.copyHeight<=130,`Home desktop header must keep copy and actions on one row at ${width}px: ${JSON.stringify(homeLayout)}`);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Home overflow at ${width}px`);
 }
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>localStorage.getItem('signal:introduction:v1')),'done');
 // Storage failures must not prevent the introduction or account form from rendering.
 const restricted=await browser.newContext({viewport:{width:320,height:720},ignoreHTTPSErrors:true});
 await restricted.addInitScript(()=>{Object.defineProperty(Storage.prototype,'getItem',{value(){throw new DOMException('Disabled','SecurityError');}});Object.defineProperty(Storage.prototype,'setItem',{value(){throw new DOMException('Disabled','SecurityError');}});});
 await restricted.route('https://localhost/**',route=>{const p=new URL(route.request().url()).pathname;return route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 const privatePage=await restricted.newPage();privatePage.on('pageerror',e=>errors.push(e.message));await privatePage.goto('https://localhost');await privatePage.getByRole('button',{name:'Skip intro',exact:true}).click();await privatePage.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('Onboarding browser checks passed: first launch, 3 animated slides, Next/Back/progress, signup/login/browse handoff, persistence, replay/close, 320–1440px layouts, focus, reduced motion and unavailable storage. No real account was created.');
} finally {await browser.close();}
