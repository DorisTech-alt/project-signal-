import { supabase } from '../lib/supabase';
export type ChatThread={id:string;requester_id:string;recipient_id:string;status:string;updated_at:string};
export type ChatMessage={id:string;sender_id:string;author_name:string;body:string;media_id:string|null;created_at:string};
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
