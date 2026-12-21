import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
let reply={},lastOptions;const fakeClient={functions:{invoke:async(_endpoint,options)=>{lastOptions=options;return reply;}}};
function load(name){const source=readFileSync(new URL('../src/services/'+name,import.meta.url),'utf8');const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const module={exports:{}};new Function('require','module','exports',code)(name=>name.includes('supabase')?{supabase:fakeClient}:{feedback:()=>{}},module,module.exports);return module.exports;}
const messaging=load('messagingApi.ts'),kyc=load('kycApi.ts');let checks=0;
for(const [call,message] of [[()=>messaging.messagingAction({action:'send'}),'The server did not confirm this request. Please try again.'],[()=>kyc.kycAction({action:'submit'}),'The server did not confirm the verification request. Please try again.']]){
 for(const body of [undefined,null,{},'ok']){reply={data:body,error:null};await assert.rejects(call, {message});checks++;}
 reply={data:{data:{saved:true}},error:null};assert.deepEqual(await call(),{saved:true});assert.equal(lastOptions.timeout,20000);checks+=2;
 reply={data:{error:'Request refused.'},error:null};await assert.rejects(call,/Request refused/);checks++;
 reply={data:null,error:{context:new Response(JSON.stringify({error:'Service unavailable.'}),{status:503})}};await assert.rejects(call,/Service unavailable/);checks++;
}
console.log(`Client response checks passed: ${checks}. Unconfirmed messaging/verification responses are rejected; confirmed responses and safe errors work. Network calls are fixtures.`);
