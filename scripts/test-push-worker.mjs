import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
let checks=0;
const code=readFileSync(new URL('../supabase/functions/messaging-api/maintenance.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const bytes=new Uint8Array(await crypto.subtle.exportKey('pkcs8',keys.privateKey));
let configured=true,providerStatus=200,claimed=0,calls=0;const updates=[],sent=[];
const service={project_id:'signal-fixture',client_email:'fixture@signal-fixture.iam.gserviceaccount.com',private_key:`-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...bytes))}\n-----END PRIVATE KEY-----`};
const module={exports:{}};new Function('module','exports','Deno',compiled)(module,module.exports,{env:{get:()=>configured?JSON.stringify(service):undefined}});
const admin={storage:{from:()=>({remove:async()=>({error:null})})},rpc:async(name,args)=>{
 if(name==='app_media_cleanup_candidates')return {data:[],error:null};
 if(name==='claim_push_batch'){claimed++;return {data:[{id:'job',notificationId:'notice',userId:'fixture-user',attempts:1,kind:'chat'}],error:null};}
 if(name==='get_api_access')return {data:{active:args.p_session_id==='active'},error:null};
 throw new Error(name);
},from:table=>{let operation='select',value,filters=[];const result={select:()=>result,eq:(...a)=>{filters.push(a);return result;},lte:()=>result,lt:()=>result,in:()=>result,limit:()=>result,update:v=>{operation='update';value=v;return result;},delete:()=>{operation='delete';return result;},insert:v=>{operation='insert';value=v;return result;},then:(resolve,reject)=>Promise.resolve().then(()=>{
 if(operation!=='select'){updates.push({table,operation,value,filters});return {error:null};}
 return {data:table==='push_devices'?[{id:'active-device',session_id:'active',token:'fixture-active-token'},{id:'old-device',session_id:'revoked',token:'fixture-old-token'}]:[],error:null};
}).then(resolve,reject)};return result;}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 calls++;
 if(url==='https://oauth2.googleapis.com/token'){
  const assertion=new URLSearchParams(options.body).get('assertion');const parts=assertion.split('.');const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));const claims=JSON.parse(new TextDecoder().decode(decode(parts[1])));
  assert.equal(claims.aud,'https://oauth2.googleapis.com/token');checks++;assert.equal(claims.scope,'https://www.googleapis.com/auth/firebase.messaging');checks++;
  assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',keys.publicKey,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])),true);checks++;
  return Response.json({access_token:'fixture-oauth-token'});
 }
 assert.equal(url,'https://fcm.googleapis.com/v1/projects/signal-fixture/messages:send');checks++;
 const payload=JSON.parse(options.body);sent.push(payload);assert.equal(payload.message.token,'fixture-active-token');checks++;
 assert.equal(payload.message.notification.body,'You have a new update. Open the app to view it.');checks++;
 assert.equal(payload.message.android.notification.channel_id,'signal_messages');checks++;
 assert.equal(payload.message.android.priority,'HIGH');checks++;
 return Response.json(providerStatus===200?{name:'fixture-message'}:{error:{details:[{errorCode:providerStatus===404?'UNREGISTERED':'UNAVAILABLE'}]}},{status:providerStatus});
};
try{
 const first=await module.exports.runMaintenance(admin);assert.equal(first.sent,1);checks++;
 assert.ok(updates.some(u=>u.table==='push_devices'&&u.value?.enabled===false&&u.filters.some(f=>f[1]==='old-device')));checks++;
 assert.ok(updates.some(u=>u.table==='push_outbox'&&u.value?.status==='sent'));checks++;
 providerStatus=503;updates.length=0;await module.exports.runMaintenance(admin);assert.ok(updates.some(u=>u.table==='push_outbox'&&u.value?.status==='pending'));checks++;
 providerStatus=404;updates.length=0;await module.exports.runMaintenance(admin);assert.ok(updates.some(u=>u.table==='push_outbox'&&u.value?.status==='skipped'));checks++;
 configured=false;const before=calls,leases=claimed;const last=await module.exports.runMaintenance(admin);assert.equal(last.pushConfigured,false);checks++;assert.equal(calls,before);checks++;assert.equal(claimed,leases);checks++;
 console.log(`Push worker checks passed: ${checks}. OAuth signature, generic payload, revoked-session exclusion, transient retry, stale-token disabling and unconfigured-provider fallback. Provider and database responses are fixtures; no push was sent.`);
}finally{globalThis.fetch=originalFetch;}
