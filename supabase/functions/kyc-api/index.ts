import { authenticateRequest, consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, requireStaffSession } from '../_shared/http.ts';
const bucket='verification-private';
const states=new Set(['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT (Abuja)','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara']);
const text=(v:unknown,min:number,max:number)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw new HttpError(400,'Check the required details and field lengths.');return v.trim();};
const uuid=(v:unknown)=>{const s=text(v,36,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))throw new HttpError(400,'Invalid verification reference.');return s;};
async function rpc(admin:any,name:string,args:Record<string,unknown>){const {data,error}=await admin.rpc(name,args);if(error)throw new HttpError(error.code==='42501'?403:409,'Verification request could not be completed. Check ownership, required evidence, application status and daily limits.');return data;}
export function validImage(bytes:Uint8Array,mime:string){
 if(mime==='image/jpeg')return bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==='image/png')return bytes.length>8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 if(mime==='image/webp')return bytes.length>12&&new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP';
 return false;
}
async function purge(admin:any){
 const now=new Date().toISOString();
 const {data:docs,error}=await admin.rpc('kyc_cleanup_candidates');if(error)throw new Error('Retention lookup failed');
 let removed=0,failures=0;
 for(const doc of docs??[]){const result=await admin.storage.from(doc.bucket_id??bucket).remove([doc.object_path]);if(result.error){failures++;continue;}const update=await admin.from('kyc_documents').update({purged_at:now}).eq('id',doc.id);if(!update.error)removed++;else failures++;}
 const {data:studentDocs,error:studentError}=await admin.rpc('student_verification_cleanup_candidates');if(studentError)throw new Error('Student retention lookup failed');
 for(const doc of studentDocs??[]){
  const result=await admin.storage.from(bucket).remove([doc.object_path]);if(result.error){failures++;continue;}
  const update=await admin.from('student_verification_documents').update({purged_at:now}).eq('id',doc.id);
  if(!update.error)removed++;else failures++;
 }
 const {data:queued,error:queueError}=await admin.from('kyc_object_cleanup').select('object_path,bucket_id').lte('not_before',now).limit(100);if(queueError)throw new Error('Cleanup queue unavailable');
 for(const row of queued??[]){const result=await admin.storage.from(row.bucket_id??bucket).remove([row.object_path]);if(!result.error){await admin.from('kyc_object_cleanup').delete().eq('object_path',row.object_path).eq('bucket_id',row.bucket_id);removed++;}else failures++;}
 // Keep minimal review records. Expired unfinished requests cannot be approved.
 const clear=await admin.from('kyc_applications').update({date_of_birth:null}).lte('retain_until',now);if(clear.error)throw new Error('Retention metadata update failed');
 const expire=await admin.from('kyc_applications').update({status:'expired'}).lte('retain_until',now).in('status',['draft','submitted','under_review']);if(expire.error)throw new Error('Expiry update failed');
 const clearStudent=await admin.from('student_verifications').update({date_of_birth:null}).lte('retain_until',now);if(clearStudent.error)throw new Error('Student retention metadata update failed');
 const expireStudent=await admin.from('student_verifications').update({status:'expired'}).lte('retain_until',now).in('status',['draft','submitted','under_review']);if(expireStudent.error)throw new Error('Student expiry update failed');
 const audit=await admin.from('audit_events').insert({action:'kyc_retention_run',target_type:'kyc_retention',metadata:{removed,failures}});if(audit.error)throw new Error('Retention audit failed');
 return {removed,failures};
}
Deno.serve(async req=>{
 if(isOptions(req))return jsonResponse({ok:true},200,req);
 try{
  // Scheduled maintenance authenticates with a scoped random Vault token, not a user session.
  const maintenance=req.headers.get('x-kyc-maintenance-token');
  if(maintenance){if(req.method!=='POST'||maintenance.length!==64)throw new HttpError(401,'Unauthorised maintenance request.');const {admin}=getSupabaseClients('');const {data,error}=await admin.rpc('authorize_kyc_maintenance',{p_token:maintenance});if(error||data!==true)throw new HttpError(401,'Unauthorised maintenance request.');return jsonResponse({data:await purge(admin)},200,req);}
  requirePost(req);const {user,admin,roles,aal}=await authenticateRequest(req);const body=await parseJsonObject(req);const action=text(body.action,2,40);
  const staff=['queue','review','read_document','purge'].includes(action);
  if(staff){requireStaffSession(roles,aal);if(!roles.some(r=>['admin','support'].includes(r)))throw new HttpError(403,'Identity reviewer access is required.');await consumeLimit(admin,`user:${user.id}`,'api:admin');}
  if(action==='mine'){
   const {data,error}=await admin.from('kyc_applications').select('id,full_name,category,occupation,state_claim,state_name,lga,status,submitted_at,reviewed_at,decision_reason,retain_until,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(10);if(error)throw new Error('Application lookup failed');
   const results=[];for(const a of data??[]){const docs=await admin.from('kyc_documents').select('id,kind,received_at,purged_at').eq('application_id',a.id).eq('active',true);if(docs.error)throw new Error('Documents unavailable');results.push({...a,documents:docs.data??[]});}return jsonResponse({data:results},200,req);
  }
  if(action==='start'){
   const state=text(body.state,2,40);if(!states.has(state))throw new HttpError(400,'Choose a listed Nigerian state or FCT.');
   const dob=text(body.dateOfBirth,10,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(dob))throw new HttpError(400,'Enter a valid date of birth.');
   const id=await rpc(admin,'start_kyc',{p_user_id:user.id,p_name:text(body.fullName,2,120),p_dob:dob,p_category:text(body.category,5,20),p_occupation:text(body.occupation,2,120),p_claim:text(body.stateClaim,6,9),p_state:state,p_lga:text(body.lga,2,100),p_consent:body.consent===true});return jsonResponse({data:{id}},201,req);
  }
  if(action==='reserve_upload'){
   await consumeLimit(admin,`user:${user.id}`,'media:reserve');await consumeLimit(admin,`user:${user.id}`,'media:day');
   const mime=text(body.mimeType,9,20),size=Number(body.size);if(!['image/jpeg','image/png','image/webp'].includes(mime)||!Number.isInteger(size)||size<1||size>4194304)throw new HttpError(400,'Use a JPEG, PNG or WebP image up to 4 MB.');
   const doc=await rpc(admin,'reserve_kyc_document',{p_user_id:user.id,p_application_id:uuid(body.applicationId),p_kind:text(body.kind,8,20),p_mime:mime,p_size:size});
   const {data,error}=await admin.storage.from(bucket).createSignedUploadUrl(doc.path,{upsert:false});if(error)throw new HttpError(503,'Private upload could not be prepared.');return jsonResponse({data:{documentId:doc.id,path:doc.path,token:data.token}},200,req);
  }
  if(action==='complete_upload'){
   await consumeLimit(admin,`user:${user.id}`,'media:complete');
   const id=uuid(body.documentId);const {data:doc,error}=await admin.from('kyc_documents').select('id,object_path,mime_type,size_bytes,application_id,active').eq('id',id).single();if(error||!doc?.active)throw new HttpError(404,'Document unavailable.');
   const {data:app,error:appError}=await admin.from('kyc_applications').select('user_id,status,retain_until').eq('id',doc.application_id).single();if(appError||app?.user_id!==user.id||app.status!=='draft'||Date.parse(app.retain_until)<=Date.now())throw new HttpError(403,'This draft cannot be changed.');
   const file=await admin.storage.from(bucket).download(doc.object_path);if(file.error||!file.data)throw new HttpError(409,'Upload the image before continuing.');
   const bytes=new Uint8Array(await file.data.arrayBuffer());if(bytes.length!==doc.size_bytes||!validImage(bytes,doc.mime_type)){await admin.storage.from(bucket).remove([doc.object_path]);throw new HttpError(400,'The upload is not a supported image or its size changed.');}
   await rpc(admin,'complete_kyc_document',{p_user_id:user.id,p_document_id:id});return jsonResponse({data:{received:true}},200,req);
  }
  if(action==='submit'||action==='withdraw'){await rpc(admin,action==='submit'?'submit_kyc':'withdraw_kyc',{p_user_id:user.id,p_application_id:uuid(body.applicationId)});return jsonResponse({data:{saved:true}},200,req);}
  if(action==='queue'){
   const {data,error}=await admin.from('kyc_applications').select('id,user_id,full_name,date_of_birth,category,occupation,state_claim,state_name,lga,status,submitted_at,decision_reason,retain_until').in('status',['submitted','under_review','approved','changes_requested']).order('submitted_at',{ascending:true}).limit(50);if(error)throw new Error('Review queue unavailable');
   const result=[];for(const a of data??[]){
    const [{data:documents,error:e},{data:submission,error:s}] = await Promise.all([
     admin.from('kyc_documents').select('id,kind,document_type,status,reviewer_note,received_at,purged_at').eq('application_id',a.id).eq('active',true),
     admin.from('kyc_submissions').select('id').eq('application_id',a.id).maybeSingle()
    ]);
    if(e||s)throw new Error('Documents unavailable');
    result.push({...a,submission_id:submission?.id??null,documents:documents??[]});
   }return jsonResponse({data:result},200,req);
  }
  if(action==='read_document'){
   const id=uuid(body.documentId),reason=text(body.reason,10,240);const {data:doc,error}=await admin.from('kyc_documents').select('object_path,storage_bucket,application_id,active,received_at,purged_at').eq('id',id).single();if(error||!doc?.active||!doc.received_at||doc.purged_at)throw new HttpError(404,'Document unavailable.');
   const {data:a,error:e}=await admin.from('kyc_applications').select('user_id,status,retain_until').eq('id',doc.application_id).single();if(e||!a||a.user_id===user.id||!['submitted','under_review','approved'].includes(a.status)||Date.parse(a.retain_until)<=Date.now())throw new HttpError(403,'Independent review access is unavailable or the document has expired.');
   const audit=await admin.from('audit_events').insert({actor_user_id:user.id,action:'kyc_document_accessed',target_type:'kyc_document',target_id:id,metadata:{reason}});if(audit.error)throw new Error('Access audit failed');
   const signed=await admin.storage.from(doc.storage_bucket??bucket).createSignedUrl(doc.object_path,60);if(signed.error)throw new Error('Private preview unavailable');return jsonResponse({data:{url:signed.data.signedUrl,expiresIn:60}},200,req);
  }
  if(action==='review'){
   if(body.decision==='approved'&&body.independentlyChecked!==true)throw new HttpError(400,'Confirm independent identity, state and business checks before approval.');
   await rpc(admin,'review_kyc',{p_actor_id:user.id,p_application_id:uuid(body.applicationId),p_decision:text(body.decision,8,20),p_reason:text(body.reason,10,1000),p_identity_ref:body.identityReference?text(body.identityReference,8,240):null,p_state_ref:body.stateReference?text(body.stateReference,8,240):null,p_business_ref:body.businessReference?text(body.businessReference,8,240):null});return jsonResponse({data:{saved:true}},200,req);
  }
  if(action==='purge')return jsonResponse({data:await purge(admin)},200,req);
  throw new HttpError(400,'Unknown verification action.');
 }catch(error){return handleError(error,req);}
});
