import { supabase } from '../lib/supabase';
export type KycDocument={id:string;kind:string;document_type?:string|null;status?:'pending'|'accepted'|'flagged'|string;received_at:string|null;purged_at:string|null};
export type KycApplication={id:string;submission_id?:string|null;user_id?:string;date_of_birth?:string|null;full_name:string;category:'individual'|'artisan'|'trader';occupation:string;state_claim:'origin'|'residence';state_name:string;lga:string;status:string;decision_reason:string|null;retain_until:string;reviewed_at?:string|null;submitted_at?:string|null;created_at?:string;documents:KycDocument[]};
export async function kycAction<T>(body:Record<string,unknown>):Promise<T>{
 if(!supabase)throw new Error('Account services are unavailable.');
 const {data,error}=await supabase.functions.invoke('kyc-api',{body,timeout:20000});
 if(error){if(error.context instanceof Response){let details:any;try{details=await error.context.clone().json();}catch{}if(typeof details?.error==='string')throw new Error(details.error);}throw new Error('Verification services could not be reached. Try again.');}
 if(data?.error)throw new Error(String(data.error));
 if(!data||typeof data!=='object'||!Object.prototype.hasOwnProperty.call(data,'data'))throw new Error('The server did not confirm the verification request. Please try again.');
 return data.data as T;
}
export async function uploadKycImage(applicationId:string,kind:string,file:File){
 if(!supabase)throw new Error('Account services are unavailable.');
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>4194304)throw new Error('Choose a JPEG, PNG or WebP photo up to 4 MB.');
 const prepared=await kycAction<{documentId:string;path:string;token:string}>({action:'reserve_upload',applicationId,kind,mimeType:file.type,size:file.size});
 const {error}=await supabase.storage.from('verification-private').uploadToSignedUrl(prepared.path,prepared.token,file,{contentType:file.type,upsert:false});
 if(error)throw new Error('The private upload failed. Check your connection and try again.');
 await kycAction({action:'complete_upload',documentId:prepared.documentId});
}

export async function requestKycResubmission(submissionId:string,documentType:string,note:string):Promise<void>{
 if(!supabase)throw new Error('Verification services are unavailable.');
 const {error}=await supabase.rpc('kyc_request_resubmission',{
  submission_id:submissionId,
  document_type:documentType,
  note,
 });
 if(error)throw new Error(error.code==='42501'?'Your staff access could not be verified.':'This correction request could not be saved. Try again.');
}
