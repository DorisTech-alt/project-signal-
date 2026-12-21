import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const load=(source,require)=>{const module={exports:{}};new Function('require','module','exports','Deno',compile(source))(require,module,module.exports,{env:{get:()=>undefined}});return module.exports;};
const http=load(readFileSync(new URL('../supabase/functions/_shared/http.ts',import.meta.url),'utf8'),()=>({createClient:()=>{throw new Error('Network forbidden');}}));
const now=Math.floor(Date.now()/1000),tokens=new Map();let authorizeCalls=0,allow=true,lastArgs;
const userId='10000000-0000-4000-8000-000000000001';
function token(method,age=0,user=userId,extra={}){const raw=['e30',btoa(JSON.stringify({session_id:crypto.randomUUID(),amr:[{method,timestamp:now-age}],...extra})).replace(/=/g,''),'fixture'].join('.');tokens.set(raw,user);return raw;}
const password=token('password'),otp=token('otp'),recovery=token('recovery'),stale=token('otp',1200),wrongUser=token('otp',0,crypto.randomUUID()),signup=token('email/signup');
const admin={rpc:async(name,args)=>{
 if(name==='get_basic_session_access')return {data:{active:allow}};
 if(name==='consume_api_limit')return {data:{allowed:true}};
 if(name==='get_api_access')return {data:{active:true}};
 if(name==='authorize_email_device'){authorizeCalls++;lastArgs=args;return {data:{verified:Boolean(args.p_proof_session)}};}
 throw new Error('Unexpected RPC');
}};
const edge=load(readFileSync(new URL('../supabase/functions/device-access/index.ts',import.meta.url),'utf8').replace('Deno.serve(handleDeviceAccess);',''),()=>({...http,getSupabaseClients:()=>({admin,caller:{auth:{getUser:async raw=>({data:{user:tokens.has(raw)?{id:tokens.get(raw)}:null},error:tokens.has(raw)?null:new Error('JWT rejected')})}}})}));
let checks=0;
async function request(access,body,status){const response=await edge.handleDeviceAccess(new Request('https://api.example.test/device-access',{method:'POST',headers:{Authorization:`Bearer ${access}`,Origin:'https://localhost'},body:JSON.stringify(body)}));assert.equal(response.status,status);checks++;return response.json();}
const payload={action:'authorize',device:'a'.repeat(64)};
assert.deepEqual(await request(password,payload,200),{verified:false});assert.equal(lastArgs.p_proof_session,null);checks++;
await request('unsigned-token',payload,401);
await request(otp,{...payload,proof:otp},401);
await request(password,{...payload,proof:wrongUser},403);
await request(password,{...payload,proof:stale},403);
await request(password,{...payload,proof:recovery},403);
const before=authorizeCalls;allow=false;await request(password,payload,401);assert.equal(authorizeCalls,before);checks++;allow=true;
assert.deepEqual(await request(password,{...payload,proof:otp},200),{verified:true});
assert.deepEqual(await request(password,{...payload,proof:signup},200),{verified:true});
assert.deepEqual(await request(password,{action:'status'},200),{verified:true});
await request(password,{...payload,device:'fingerprint'},400);
for(const claims of [{},{amr:[{method:'password',timestamp:now+100}]},{amr:[{method:'password',timestamp:String(now)}]},{amr:[{method:'otp',timestamp:now}],user_metadata:{verified:true}}]){assert.equal(edge.freshMethod(claims,['password'],now),false);checks++;}
assert.equal(edge.freshMethod({session_id:'fixture',amr:[{method:'password',timestamp:now}]},['password'],now),true);checks++;
console.log(`Device access security checks passed: ${checks}. JWT verification and database calls are fixtures; no network requests.`);
