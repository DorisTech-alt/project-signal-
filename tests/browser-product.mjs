import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined, headless:true, args:['--no-sandbox','--disable-dev-shm-usage'] });
try {
 const context = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, ignoreHTTPSErrors:true });
 const errors=[]; let failReviews=false, failServices=false, serviceCalls=0, productCalls=0;
 await context.addInitScript(() => { localStorage.setItem('signal:introduction:v1', 'done'); });
await context.route('https://localhost/**', route => {
  const name=new URL(route.request().url()).pathname;
  return route.fulfill({path:path.resolve(root,'.'+(name==='/'?'/index.html':name))});
 });
 await context.route(`${backend}/**`, async route => {
  const request=route.request(), name=new URL(request.url()).pathname;
  const body=request.postData()?JSON.parse(request.postData()):{};
  let data={data:[]},status=200;
  if(name.endsWith('/public-feed')) {
   if(body.feed==='service_listing_feed') {
    serviceCalls++; assert.ok(body.limit>=1&&body.limit<=100);
    if(failServices) { status=503; data={error:'Unavailable'}; }
    else data={data:[{id:'service-1',business_name:'Yaba Repairs',category_key:'Home repairs',broad_area:'Yaba',description:'QA sample listing. Home and appliance repairs in Yaba.',price_note:null,created_at:'2026-10-19T10:00:00Z'}]};
   }
   if(body.feed==='service_review_feed'&&failReviews) {status=503;data={error:'Unavailable'};}
   if(body.feed==='official_welcome_feed') data={data:[{id:'5f000000-0000-4000-8000-000000000002',author_id:'5f000000-0000-4000-8000-000000000001',author_name:'Project Goke Official',author_handle:'project_signal_official',body:'Welcome to Project Goke! We connect you with trusted local services, communities, student opportunities, verified news and earn campaigns.',media_id:null,created_at:'2026-12-27T08:00:00Z',edited_at:null,like_count:0,comment_count:0,liked_by_me:false,saved_by_me:false}]};
   if(body.feed==='news_feed') data={data:[{id:'news-1',title:'Local market opens',body:'A new market opened this week.',category_key:'Local',published_at:'2026-10-19T10:00:00Z',updated_at:'2026-10-19T10:00:00Z',status:'published',source_url:null,retraction_note:null}]};
  }
  if(name.endsWith('/product-api')) { productCalls++; data={data:{}}; }
  return route.fulfill({status,json:data});
 });
 const page=await context.newPage(); page.on('pageerror',error=>errors.push(error.message));
 await page.goto('https://localhost/#account');
 await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 await page.getByRole('button',{name:'Browse first',exact:true}).click();
 await page.getByText('Yaba Repairs',{exact:true}).waitFor();
 await page.getByText('Local market opens',{exact:true}).waitFor();
 assert.equal(await page.getByText('Not connected',{exact:true}).count(),0);
 assert.equal(await page.getByText('Preview only',{exact:true}).count(),0);
 // Guest Home shows the official welcome card with the branded fallback, never an image.
 await page.getByRole('button',{name:'Open in Social',exact:true}).waitFor();
 const homeWelcome=page.locator('.home-welcome-card');
 assert.ok((await homeWelcome.textContent()).includes('Project Goke Official'),'the guest Home card names the official author');
 assert.equal(await homeWelcome.locator('img').count(),0,'the Home welcome card uses the branded fallback, never an image');
 assert.equal(await homeWelcome.locator('.official-welcome-art').count(),1,'the Home welcome card renders the token-driven fallback art');
 // Opening the card deep-links into Social with the shared post target preserved.
 await homeWelcome.getByRole('button',{name:'Open in Social',exact:true}).click();
 await page.waitForURL(/\?post=5f000000-0000-4000-8000-000000000002#social/);
 const guestCard=page.locator('#social-post-5f000000-0000-4000-8000-000000000002');
 await guestCard.waitFor();
 assert.ok((await guestCard.textContent()).includes('Welcome to Project Goke!'),'the guest Social preview shows the official welcome post');
 assert.equal(await guestCard.locator('img').count(),0,'the guest preview fallback renders no image element');
 assert.ok((await page.textContent('.social-shell')).includes('Sign in to like, reply, save or report.'),'guest actions route to sign-in');
 assert.equal(await page.locator('.social-shell > h2').count(),0,'guest Social reuses the page heading instead of duplicating its title');
 await guestCard.getByRole('button',{name:'Share',exact:true}).click();
 await page.locator('.social-shell [role="status"]').filter({hasText:/Link copied|Sharing isn.t available here/}).first().waitFor();
 await guestCard.getByRole('button',{name:'Like',exact:true}).click();
 await page.getByRole('heading',{name:'Welcome back',exact:true}).waitFor();
 assert.equal(productCalls,0,'guest Social never invokes authenticated RPCs');
 await page.goto('https://localhost/#home');
 await page.getByRole('button',{name:'Open in Social',exact:true}).waitFor();
 failReviews=true;
 await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('button',{name:'Services',exact:true}).click();
 await page.getByRole('heading',{name:'Yaba Repairs',exact:true}).waitFor();
 await page.getByRole('alert').filter({hasText:'Reviews:'}).waitFor();
 assert.equal(await page.locator('.product-area-hero,.product-area-list').count(),0);
 assert.equal(await page.locator('.product-section-heading').count(),0,'Local services drops the promo banner card');
 assert.equal(await page.locator('.product-area-compact-help').count(),1,'Local services keeps a compact Help row');
 assert.equal(await page.getByText('Find local providers',{exact:true}).count(),0,'Local services promo copy is removed');
 assert.equal(await page.getByRole('heading',{name:'Approved local services',exact:true}).count(),0,'Local services skips the intro panel heading');
 assert.equal(await page.getByText('Explore reviewed providers by service and area.',{exact:false}).count(),0,'Local services drops the verbose intro copy');
 assert.equal(await page.getByText('QA sample listing.',{exact:false}).count(),0,'Local services never displays legacy QA sample prefixes');
 assert.equal(await page.getByText('Home and appliance repairs in Yaba.',{exact:true}).count() >= 1,true,'Local services still shows the cleaned listing description');
 await page.getByRole('button',{name:'Help',exact:true}).click();
 const help=page.getByRole('dialog',{name:'Help',exact:true}); await help.waitFor();
 assert.equal(await help.getByText('Browse by service.',{exact:true}).isVisible(),true);
 await help.getByRole('button',{name:'Close help'}).click();
 failReviews=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByRole('heading',{name:'Yaba Repairs',exact:true}).waitFor();
 await page.getByRole('alert').waitFor({state:'hidden'});
 const servicesLayout=await page.evaluate(()=>{
  const box=element=>{if(!element)return null;const rect=element.getBoundingClientRect();return {top:rect.top,bottom:rect.bottom,left:rect.left,right:rect.right,width:rect.width,height:rect.height};};
  const heading=document.querySelector('.page-heading'),help=document.querySelector('.product-area-compact-help'),card=document.querySelector('.service-directory-card'),panel=document.querySelector('.service-directory-panel'),layout=document.querySelector(".product-area-layout[data-area='services']");
  const cardStyle=card?getComputedStyle(card):null,panelStyle=panel?getComputedStyle(panel):null;
  const headingBox=box(heading),helpBox=box(help),cardBox=box(card),panelBox=box(panel),layoutBox=box(layout);
  return {headingGap:headingBox&&helpBox?helpBox.top-headingBox.bottom:null,helpToCard:helpBox&&cardBox?cardBox.top-helpBox.bottom:null,cardWidth:cardBox?cardBox.width:0,layoutWidth:layoutBox?layoutBox.width:0,panelPadding:panelStyle?parseFloat(panelStyle.paddingLeft):null,cardPadding:cardStyle?parseFloat(cardStyle.paddingLeft):null};
 });
 assert.ok(servicesLayout&&servicesLayout.headingGap!==null&&servicesLayout.headingGap<=4&&servicesLayout.helpToCard!==null&&servicesLayout.helpToCard<=4,`Local services keeps Help and the first card close to the page heading: ${JSON.stringify(servicesLayout)}`);
 assert.ok(servicesLayout&&servicesLayout.panelPadding===0&&servicesLayout.cardWidth>=servicesLayout.layoutWidth-1&&servicesLayout.cardPadding>=16,`Local services cards use the full width with comfortable padding: ${JSON.stringify(servicesLayout)}`);
 failServices=true;
 const mobileNav=page.getByRole('navigation',{name:'Mobile navigation'});
 await mobileNav.getByRole('button',{name:'More navigation options'}).click();
 await page.locator('#primary-navigation').getByRole('button',{name:'News',exact:true}).click();
 await page.getByText('Local market opens',{exact:true}).waitFor();
 await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('button',{name:'Services',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'Services:'}).waitFor();
 assert.equal(await page.getByText('No approved service listings yet.',{exact:false}).count(),0,'Failed feed must not appear empty');
 failServices=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByRole('heading',{name:'Yaba Repairs',exact:true}).waitFor();
 for(const width of [320,390,1440]) {
  await page.setViewportSize({width,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}px`);
  assert.equal(await page.getByText('Workspace',{exact:true}).count(),0);
 }
 assert.ok(serviceCalls>=5); assert.deepEqual(errors,[]);
 console.log('Product browser checks passed: real Home responses, official welcome card with branded fallback and ?post= deep link, read-only guest Social preview with share and sign-in gating and no authenticated RPCs, section Help, independent reviews failure, Retry, failed-feed/empty distinction and responsive layout. Backend responses are fixtures.');
} finally { await browser.close(); }
