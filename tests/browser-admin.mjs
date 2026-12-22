import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'npm:playwright@1.62.1');
const backendUrl=process.env.VITE_SUPABASE_URL || 'https://gnzjjlwkzouppyrmxtoq.supabase.co';
(async()=>{
 const root=fileURLToPath(new URL('../dist/',import.meta.url));const user={id:'10000000-0000-4000-8000-000000000001',email:'admin-fixture@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),app_metadata:{provider:'email',providers:['email']},user_metadata:{},created_at:new Date().toISOString(),updated_at:new Date().toISOString(),factors:[{id:'20000000-0000-4000-8000-000000000001',factor_type:'totp',status:'verified',friendly_name:'Test authenticator'}]};
 let aal='aal1';const jwt=()=>[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal,exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),session_id:'30000000-0000-4000-8000-000000000001'})).toString('base64url'),'test-signature'].join('.');
 const session=()=>({access_token:jwt(),refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user});
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,headless:true,args:['--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,ignoreHTTPSErrors:true});
 await ctx.addInitScript(() => { localStorage.setItem('signal:introduction:v1','done'); });
 await ctx.addInitScript('localStorage.setItem("sb-gnzjjlwkzouppyrmxtoq-auth-token",'+JSON.stringify(JSON.stringify(session()))+')');
 await ctx.route('https://localhost/**',async route=>{let p=new URL(route.request().url()).pathname;await route.fulfill({path:path.resolve(root,'.'+(p==='/'?'/index.html':p))});});
 await ctx.route(`${backendUrl}/**`,async route=>{
  const backendRequests=[];\n  const corsHeaders={'access-control-allow-origin':'https://localhost','access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','access-control-allow-headers':'*'};
  backendRequests.push({method:route.request().method(),path:new URL(route.request().url()).pathname});\n  if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:corsHeaders});return;}
  const u=new URL(route.request().url());let result={};
  if(u.pathname.endsWith('/device-access'))result={verified:true};
  else if(u.pathname.endsWith('/auth/v1/user'))result=user;
  else if(u.pathname.endsWith('/challenge'))result={id:'40000000-0000-4000-8000-000000000001',expires_at:Date.now()+60000};
  else if(u.pathname.endsWith('/factors')){const factor={id:'20000000-0000-4000-8000-000000000001',factor_type:'totp',status:'verified',friendly_name:'Test authenticator'};result={all:[factor],totp:[factor]};}
  else if(u.pathname.endsWith('/aal'))result={currentLevel:aal,nextLevel:'aal2'};
  else if(u.pathname.endsWith('/verify')){aal='aal2';result=session();}
  else if(u.pathname.includes('/product-api'))result={data:{roles:['requester','admin'],aal,reports:[],privacyRequests:[],audit:[]}};
  else result=[];
  await route.fulfill({status:200,headers:{...corsHeaders,'content-type':'application/json'},body:JSON.stringify(result)});
 });
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('https://localhost/#account');await page.locator('#boot-splash').waitFor({state:'detached'});await page.getByRole('heading',{name:'Account / Profile',exact:true}).waitFor({timeout:10000});
 try{await page.getByRole('button',{name:'Staff tools',exact:true}).waitFor({timeout:5000});}catch(error){throw new Error('Staff tools did not render. Requests: '+JSON.stringify(backendRequests)+'; headings: '+JSON.stringify(await page.getByRole('heading').allTextContents())+'; body: '+(await page.locator('body').innerText()).slice(0,1200));}await page.getByRole('button',{name:'Staff tools',exact:true}).click();await page.getByRole('heading',{name:'Administration',exact:true}).waitFor();assert.ok(await page.getByText('Verify your authenticator in Account security before continuing.',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('button',{name:'Security',exact:true}).click();await page.getByLabel('Authenticator code',{exact:true}).fill('123456');await page.getByRole('button',{name:'Verify code',exact:true}).click();await page.getByText('Two-step verification active',{exact:true}).waitFor();await page.getByRole('button',{name:'Back to Settings',exact:true}).click();await page.getByRole('button',{name:'Staff tools',exact:true}).click();await page.getByRole('button',{name:'Refresh staff tools',exact:true}).click();await page.getByRole('heading',{name:'Staff access',exact:true}).waitFor();assert.ok(await page.getByRole('heading',{name:'Account restrictions',exact:true}).isVisible());assert.ok(await page.getByRole('heading',{name:'Record an independent verification',exact:true}).isVisible());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);await browser.close();console.log('Mocked staff UI checks passed: session rendering, MFA challenge, staff refresh, role management, suspension and independent verification forms. No hosted user or privilege was created.');
})().catch(e=>{console.error(e);process.exit(1)});

// Keep this browser fixture aligned with the grouped Settings navigation and MFA API responses.
