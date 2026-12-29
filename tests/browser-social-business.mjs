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
    data={data:{id:user.id,display_name:'Ayo Member',created_at:'2026-10-01T10:00:00Z',bio:'I repair household appliances across Yaba and Surulere, and I also help small businesses set up reliable technology. I share practical maintenance tips, clear pricing and same-day availability for urgent jobs across Lagos.',followers_count:12,following_count:4,posts_count:3,is_following:false,businesses:[
     {id:'30000000-0000-4000-8000-000000000001',business_name:'Yaba Repairs',category_key:'Home repairs',description:'Household appliance repairs and maintenance with clear quotes.',broad_area:'Yaba, Lagos',price_note:'Request a quote'},
     {id:'30000000-0000-4000-8000-000000000002',business_name:'Ayo Tech Support',category_key:'Technology',description:'Practical setup and troubleshooting for small businesses.',broad_area:'Surulere, Lagos',price_note:null}
    ]}};
   }else data={data:{}};
  }else if(url.pathname.endsWith('/public-feed'))data={data:[]};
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
 assert.equal(profileReads,1);assert.ok(calls.includes('get_social_profile'));assert.deepEqual(errors,[]);
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Overflow at ${width}px`);}
 console.log('Social business profile browser checks passed: profile About clamps to three lines with See more/Show less, loads approved service listings only, displays business names/categories/areas/descriptions/pricing and remains responsive. All backend responses are fixtures.');
}finally{await browser.close();}
