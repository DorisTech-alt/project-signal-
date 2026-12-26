import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const backend = process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
const browser = await chromium.launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined, headless:true, args:['--no-sandbox','--disable-dev-shm-usage'] });
try {
 const context = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, ignoreHTTPSErrors:true });
 const errors=[]; let failReviews=false, failServices=false, serviceCalls=0;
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
    else data={data:[{id:'service-1',business_name:'Yaba Repairs',category_key:'Home repairs',broad_area:'Yaba',description:'Home and appliance repairs in Yaba.',price_note:null,created_at:'2026-10-19T10:00:00Z'}]};
   }
   if(body.feed==='service_review_feed'&&failReviews) {status=503;data={error:'Unavailable'};}
   if(body.feed==='news_feed') data={data:[{id:'news-1',title:'Local market opens',body:'A new market opened this week.',category_key:'Local',published_at:'2026-10-19T10:00:00Z',updated_at:'2026-10-19T10:00:00Z',status:'published',source_url:null,retraction_note:null}]};
  }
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
 await page.getByRole('button',{name:'Help',exact:true}).click();
 const help=page.getByRole('dialog',{name:'Help',exact:true}); await help.waitFor();
 assert.equal(await help.getByText('Browse by service.',{exact:true}).isVisible(),true);
 await help.getByRole('button',{name:'Close help'}).click();
 failReviews=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByRole('heading',{name:'Yaba Repairs',exact:true}).waitFor();
 await page.getByRole('alert').waitFor({state:'hidden'});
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
 console.log('Product browser checks passed: real Home responses, section Help, independent reviews failure, Retry, failed-feed/empty distinction and responsive layout. Backend responses are fixtures.');
} finally { await browser.close(); }
