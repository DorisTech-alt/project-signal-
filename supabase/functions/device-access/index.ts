import { consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';
type Claims = {session_id:string;amr?:{method:string;timestamp:number}[]};
// Decode only after Auth has verified the exact JWT. No user_metadata trust decisions.
async function identity(token:string){
 const {caller,admin}=getSupabaseClients(`Bearer ${token}`);
 const {data,error}=await caller.auth.getUser(token);
 if(error||!data.user)throw new HttpError(401,'Sign in again.');
 let claims:Claims;try{claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));}catch{throw new HttpError(401,'Invalid session.');}
 if(!/^[a-f0-9-]{36}$/i.test(claims.session_id))throw new HttpError(401,'Invalid session.');
 const access=await admin.rpc('get_basic_session_access',{p_user_id:data.user.id,p_session_id:claims.session_id});
 if(access.error)throw new HttpError(503,'Account verification is unavailable.');
 if(!access.data?.active)throw new HttpError(401,'Account access is unavailable.');
 return {user:data.user,claims,admin};
}
export function freshMethod(claims:Claims,methods:string[],now=Date.now()/1000){
 return Boolean(claims.amr?.some(m=>methods.includes(m.method)&&Number.isFinite(m.timestamp)&&m.timestamp<=now+30&&m.timestamp>=now-600));
}
export async function handleDeviceAccess(req:Request){
 if(isOptions(req))return jsonResponse({},200,req);
 try{
  requirePost(req);const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')??'';
  const {user,claims,admin}=await identity(token);await consumeLimit(admin,`user:${user.id}`,'api:write');
  const body=await parseJsonObject(req);
  if(body.action==='status'){
   const result=await admin.rpc('get_api_access',{p_user_id:user.id,p_session_id:claims.session_id});
   if(result.error)throw new HttpError(503,'Account verification is unavailable.');
   return jsonResponse({verified:result.data?.active===true},200,req);
  }
  if(body.action!=='authorize'||typeof body.device!=='string'||!/^[a-f0-9]{64}$/.test(body.device))throw new HttpError(400,'Invalid device request.');
  if(!freshMethod(claims,['password']))throw new HttpError(401,'Enter your password again to continue.');
  let proofSession:string|null=null;
  if(body.proof){
   if(typeof body.proof!=='string'||body.proof.length>12000)throw new HttpError(400,'Invalid email verification.');
   const proof=await identity(body.proof);
   if(proof.user.id!==user.id||!freshMethod(proof.claims,['otp','email/signup']))throw new HttpError(403,'Verify the latest email code.');
   proofSession=proof.claims.session_id;
  }
  const result=await admin.rpc('authorize_email_device',{p_user_id:user.id,p_session_id:claims.session_id,p_device_hash:await sha256(body.device),p_proof_session:proofSession,p_password_at:Math.max(...(claims.amr??[]).filter(m=>m.method==='password').map(m=>m.timestamp))});
  if(result.error)throw new HttpError(403,'Device verification failed. Sign in and request a new code.');
  return jsonResponse(result.data,200,req);
 }catch(error){return handleError(error,req);}
}
Deno.serve(handleDeviceAccess);
