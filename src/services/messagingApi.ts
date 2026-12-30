import { supabase } from '../lib/supabase';
import { feedback } from '../lib/feedback';
export type ChatThread={id:string;requester_id:string;recipient_id:string;status:string;updated_at:string;peer_id?:string;display_name?:string;avatar_url?:string|null;last_message?:string;last_message_at?:string;last_message_sender_id?:string|null;unread_count?:number};
export type ChatMessage={id:string;sender_id:string;author_name:string;author_avatar_url?:string|null;body:string;media_id:string|null;created_at:string};
export type InboxResult={threads:ChatThread[];blockedPeerIds?:string[];syncedAt?:string;delta?:boolean};
export type AppNotice={id:string;title:string;body:string;kind:string;read_at:string|null;created_at:string;target_type?:'profile'|'post'|null;target_id?:string|null};
export class MessagingError extends Error{constructor(message:string,public retryAfter=0){super(message);}}
let cooldownUntil=0;
export function resetMessagingCooldown(){cooldownUntil=0;}
// Raw backend text is never shown to people; map it to one honest message.
function friendlyActionError(message:string):string{
 return message==='This action is unavailable. Check permissions, membership, attachment and conversation status.'
  ?'This action is unavailable right now. Please try again.':message;
}
export async function messagingAction<T=unknown>(payload:Record<string,unknown>):Promise<T>{
 if(!supabase)throw new MessagingError('Online services are unavailable.');
 const seconds=Math.ceil((cooldownUntil-Date.now())/1000);if(seconds>0)throw new MessagingError(`Please wait ${seconds} seconds before trying again.`,seconds);
 const {data,error}=await supabase.functions.invoke('messaging-api',{body:payload,timeout:20000});
 if(error){let message='The request could not be completed. Check your connection.';let retry=0;
  if(error.context instanceof Response){const response=error.context;try{const body=await response.clone().json();if(typeof body.error==='string')message=friendlyActionError(body.error);}catch{/* Keep the safe fallback. */}
   if(response.status===429){retry=Math.min(86400,Math.max(1,Number(response.headers.get('Retry-After'))||60));cooldownUntil=Date.now()+retry*1000;message+=` Try again in ${retry} seconds.`;}}
  throw new MessagingError(message,retry);
 }
 if(data?.error)throw new MessagingError(friendlyActionError(String(data.error)));
 if(!data||typeof data!=='object'||!Object.prototype.hasOwnProperty.call(data,'data'))throw new MessagingError('We could not confirm this request. Please try again.');
 return data.data as T;
}
export async function prepareChatPhoto(file:File):Promise<File>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new MessagingError('Choose a JPEG, PNG or WebP photo up to 8 MB.');
 const image=await createImageBitmap(file);try{
  if(image.width*image.height>40_000_000)throw new MessagingError('Choose a smaller photo, up to 40 megapixels.');
  const scale=Math.min(1,1600/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw new MessagingError('Photo preparation is unavailable.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.8));if(!blob||blob.size>2097152)throw new MessagingError('Choose a smaller photo. The prepared image must be under 2 MB.');
  return new File([blob],'photo.jpg',{type:'image/jpeg'});
 }finally{image.close();}
}
export async function uploadAppPhoto(file:File,destination:Record<string,unknown>):Promise<string>{
 if(!supabase)throw new MessagingError('Online services are unavailable.');const image=await prepareChatPhoto(file);
 const prepared=await messagingAction<{id:string;path:string;token:string}>({action:'reserve_media',...destination,mimeType:image.type,size:image.size});
 const result=await supabase.storage.from('app-photos').uploadToSignedUrl(prepared.path,prepared.token,image,{contentType:image.type,upsert:false});if(result.error)throw new MessagingError('Photo upload failed. Please try again.');await messagingAction({action:'complete_media',id:prepared.id});feedback('success');return prepared.id;
}
