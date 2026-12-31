import { authenticateRequest, consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, requireStaffSession } from '../_shared/http.ts';
import { runMaintenance } from './maintenance.ts';
const bucket='app-photos';
const text=(v:unknown,min:number,max:number)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw new HttpError(400,'Check the required details and field lengths.');return v.trim();};
const uuid=(v:unknown)=>{const s=text(v,36,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))throw new HttpError(400,'Invalid reference.');return s;};
export function validImage(bytes:Uint8Array,mime:string){
 if(mime==='image/jpeg')return bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==='image/png')return bytes.length>8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 if(mime==='image/webp')return bytes.length>12&&new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP';return false;
}
async function rpc(admin:any,user:string,action:string,data:Record<string,unknown>){const result=await admin.rpc('messaging_action',{p_user:user,p_action:action,p_data:data});if(result.error){const code=result.error.code;if(result.error.message?.includes('rate_limited'))throw new HttpError(429,'Your limit has been reached. Please try again later.',60);throw new HttpError(code==='42501'?403:code==='22023'||code==='23514'?400:409,'This action is unavailable. Check permissions, membership, attachment and conversation status.');}return result.data;}
const memberFallback='Project Goke member';
const reportReasons=['privacy','misleading_terms','harassment','safety','spam','other'];
async function signedAvatar(admin:any,row:{avatar_url?:string|null;photo_object_path?:string|null}){
 try{
  if(row.avatar_url){const signed=await admin.storage.from('profile-photos').createSignedUrl(row.avatar_url,120);if(!signed.error&&signed.data?.signedUrl)return signed.data.signedUrl;}
  if(row.photo_object_path){const signed=await admin.storage.from(bucket).createSignedUrl(row.photo_object_path,120);if(!signed.error&&signed.data?.signedUrl)return signed.data.signedUrl;}
 }catch{/* Avatars are optional enrichment. */}
 return null;
}
async function profileDirectory(admin:any,ids:string[]){
 const directory=new Map<string,{display_name:string;avatar_url:string|null}>();
 const unique=Array.from(new Set(ids.filter(id=>typeof id==='string'&&id.length>0)));
 if(!unique.length)return directory;
 try{
  const result=await admin.from('profiles').select('id,display_name,avatar_url,photo_object_path').in('id',unique);
  const rows=Array.isArray(result?.data)?result.data:[];
  await Promise.all(rows.map(async(row:any)=>{
   const name=typeof row.display_name==='string'?row.display_name.trim():'';
   directory.set(row.id,{display_name:name||memberFallback,avatar_url:await signedAvatar(admin,row)});
  }));
 }catch{/* Fall back to neutral names when profiles cannot be read. */}
 return directory;
}
async function enrichInbox(admin:any,userId:string,threads:any[]){
 const peers=threads.map((t:any)=>t.requester_id===userId?t.recipient_id:t.requester_id);
 const directory=await profileDirectory(admin,peers);
 return Promise.all(threads.map(async(t:any)=>{
  const peerId=t.requester_id===userId?t.recipient_id:t.requester_id;
  const profile=directory.get(peerId);
  let lastMessage='';let lastMessageAt=t.updated_at??null;let lastMessageSenderId:string|null=null;let unreadCount=0;
  try{
   const result=await admin.from('chat_messages').select('sender_id,body,media_id,created_at').eq('thread_id',t.id).is('hidden_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
   const rows=Array.isArray(result?.data)?result.data:[];
   if(rows.length){
    const latest=rows[0];
    lastMessageAt=latest.created_at??t.updated_at??null;
    lastMessageSenderId=latest.sender_id??null;
    lastMessage=typeof latest.body==='string'?latest.body.trim():'';
    if(!lastMessage&&latest.media_id)lastMessage='Photo';
    if(lastMessage.length>160)lastMessage=lastMessage.slice(0,160);
    for(const row of rows){if(row.sender_id===userId)break;unreadCount++;}
   }
  }catch{/* A preview failure must not hide the conversation list. */}
  return {...t,peer_id:peerId,display_name:profile?.display_name??memberFallback,avatar_url:profile?.avatar_url??null,last_message:lastMessage,last_message_at:lastMessageAt,last_message_sender_id:lastMessageSenderId,unread_count:unreadCount};
 }));
}
async function blockedPeerIds(admin:any,userId:string){
 const ids=new Set<string>();
 try{
  const result=await admin.from('user_blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
  for(const row of Array.isArray(result?.data)?result.data:[]){
   const other=row?.blocker_id===userId?row?.blocked_id:row?.blocker_id;
   if(typeof other==='string'&&other!==userId)ids.add(other);
  }
 }catch{/* Block filtering is best-effort; access checks still apply. */}
 return Array.from(ids);
}
async function canReadThread(admin:any,userId:string,threadId:string){
 try{
  const thread=await admin.from('chat_threads').select('requester_id,recipient_id,status').eq('id',threadId).maybeSingle();
  if(thread.error||!thread.data||thread.data.status!=='accepted')return false;
  if(thread.data.requester_id!==userId&&thread.data.recipient_id!==userId)return false;
  const blocked=await admin.from('user_blocks').select('blocker_id').or(`and(blocker_id.eq.${thread.data.requester_id},blocked_id.eq.${thread.data.recipient_id}),and(blocker_id.eq.${thread.data.recipient_id},blocked_id.eq.${thread.data.requester_id})`).limit(1);
  return !blocked.error&&!blocked.data?.length;
 }catch{return false;}
}
async function canReadCommunity(admin:any,userId:string,communityId:string){
 try{
  const [community,membership]=await Promise.all([
   admin.from('communities').select('status').eq('id',communityId).maybeSingle(),
   admin.from('community_memberships').select('status').eq('community_id',communityId).eq('user_id',userId).maybeSingle(),
  ]);
  if(community.error||membership.error||community.data?.status!=='published')return false;
  return ['active','muted'].includes(String(membership.data?.status??''));
 }catch{return false;}
}
async function enrichMessages(admin:any,userId:string,items:any[]){
 if(!Array.isArray(items))return items;
 const directory=await profileDirectory(admin,items.map((m:any)=>m?.sender_id));
 return items.map((m:any)=>{
  const profile=typeof m?.sender_id==='string'?directory.get(m.sender_id):undefined;
  if(m?.sender_id===userId)return {...m,author_name:'You',author_avatar_url:profile?.avatar_url??null};
  const rawName=typeof m?.author_name==='string'?m.author_name.trim():'';
  const looksLikeId=/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(rawName)||/^member\s+[0-9a-f]/i.test(rawName);
  const authorName=profile?.display_name??(rawName&&rawName!=='Member'&&!looksLikeId?rawName:memberFallback);
  return {...m,author_name:authorName,author_avatar_url:profile?.avatar_url??null};
 });
}
function boundedReportDetails(details:string){let value=details;while(value&&new TextEncoder().encode(JSON.stringify({details:value})).length>3400)value=value.slice(0,Math.max(0,Math.floor(value.length*0.8)));return value;}
Deno.serve(async req=>{
 if(isOptions(req))return jsonResponse({ok:true},200,req);
 try{
  const maintenance=req.headers.get('x-messaging-maintenance-token');
  if(maintenance){if(req.method!=='POST'||maintenance.length!==64)throw new HttpError(401,'Invalid worker request.');const {admin}=getSupabaseClients('');const check=await admin.rpc('authorize_messaging_maintenance',{p_token:maintenance});if(check.error||check.data!==true)throw new HttpError(401,'Invalid worker request.');return jsonResponse({data:await runMaintenance(admin)},200,req);}
  requirePost(req);const {user,admin,roles,aal}=await authenticateRequest(req);const body=await parseJsonObject(req);const action=text(body.action,2,35);
  if(!['inbox','request_chat','respond_chat','messages','send','reserve_media','complete_media','read_media','notifications','read_notice','admin_notice','hide_message','report_chat','register_device','disable_device','push_status','news_photo','read_social_media','read_sponsor_media'].includes(action))throw new HttpError(400,'Unknown action.');
  if(action==='admin_notice'||action==='hide_message'&&body.moderate===true){requireStaffSession(roles,aal);if(action==='admin_notice'&&!roles.includes('admin'))throw new HttpError(403,'Administrator access is required.');}
  for(const key of ['threadId','communityId','id','userId','mediaId','clientId','beforeId','afterId'])if(body[key]!=null&&body[key]!=='')body[key]=uuid(body[key]);
  for(const key of ['before','after','updatedAfter'])if(body[key]!=null&&body[key]!==''){if(typeof body[key]!=='string'||!Number.isFinite(Date.parse(body[key])))throw new HttpError(400,'Invalid page cursor.');body[key]=new Date(body[key]).toISOString();}
  if(action==='send'){text(body.body??'',0,2000);uuid(body.clientId);await consumeLimit(admin,`user:${user.id}`,'chat:send');await consumeLimit(admin,`user:${user.id}`,'chat:hour');}
  if(action==='request_chat'){uuid(body.userId);await consumeLimit(admin,`user:${user.id}`,'chat:request');}
  if(action==='report_chat'){
   await consumeLimit(admin,`user:${user.id}`,'chat:report');
   const threadId=uuid(body.threadId);
   const reason=text(body.reason,2,30);
   if(!reportReasons.includes(reason))throw new HttpError(400,'Choose a reason for the report.');
   const details=text(body.details??'',0,2000);
   const thread=await admin.from('chat_threads').select('id,requester_id,recipient_id').eq('id',threadId).maybeSingle();
   if(thread.error||!thread.data)throw new HttpError(404,'Conversation unavailable.');
   if(thread.data.requester_id!==user.id&&thread.data.recipient_id!==user.id)throw new HttpError(403,'Conversation unavailable.');
   const reportedUserId=thread.data.requester_id===user.id?thread.data.recipient_id:thread.data.requester_id;
   const metadata:Record<string,string>={reason,reported_user_id:reportedUserId};
   const kept=boundedReportDetails(details);
   if(kept)metadata.details=kept;
   const saved=await admin.from('audit_events').insert({actor_user_id:user.id,action:'chat_report_submitted',target_type:'chat_thread',target_id:threadId,metadata});
   if(saved.error)throw new HttpError(503,'Your report could not be sent. Please try again.');
   return jsonResponse({data:{saved:true}},200,req);
  }
  if(action==='notifications')await consumeLimit(admin,`user:${user.id}`,'notice:read');
  if(action==='notifications'){
   const query=admin.from('app_notifications').select('id,title,body,kind,read_at,created_at,target_type,target_id').eq('user_id',user.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(30);
   if(body.before&&body.beforeId)query.or(`created_at.lt.${body.before},and(created_at.eq.${body.before},id.lt.${body.beforeId})`);else if(body.before)query.lt('created_at',body.before);
   const result=await query;
   if(result.error)throw new HttpError(503,'Notifications could not be loaded.');
   return jsonResponse({data:result.data??[]},200,req);
  }
  if(action==='admin_notice'){text(body.title,3,120);text(body.body,1,1000);uuid(body.userId);await consumeLimit(admin,`user:${user.id}`,'notice:send');}
  if(action==='hide_message'){
   // Staff moderation is explicitly marked so a normal aal1 session cannot use its staff role.
   const row=await admin.from('chat_messages').select('sender_id').eq('id',uuid(body.id)).maybeSingle();if(row.error||!row.data)throw new HttpError(404,'Message unavailable.');
   if(row.data.sender_id!==user.id){requireStaffSession(roles,aal);if(!roles.some(r=>['admin','community_moderator'].includes(r)))throw new HttpError(403,'Community moderator access is required.');}
  }
  if(action==='reserve_media'){
   if(!['chat','news','social','sponsor','profile'].includes(String(body.purpose)))throw new HttpError(400,'Select what this photo is for.');
   if(!['image/jpeg','image/png','image/webp'].includes(String(body.mimeType))||!Number.isInteger(body.size)||Number(body.size)<1||Number(body.size)>2097152)throw new HttpError(400,'Choose a JPEG, PNG or WebP image up to 2 MB.');
   await consumeLimit(admin,`user:${user.id}`,'media:reserve');await consumeLimit(admin,`user:${user.id}`,'media:day');
   const doc=await rpc(admin,user.id,action,body);const signed=await admin.storage.from(bucket).createSignedUploadUrl(doc.object_path,{upsert:false});if(signed.error)throw new HttpError(503,'Photo upload is unavailable.');return jsonResponse({data:{id:doc.id,path:doc.object_path,token:signed.data.token}},200,req);
  }
  if(action==='complete_media'){
   await consumeLimit(admin,`user:${user.id}`,'media:complete');const id=uuid(body.id);const result=await admin.from('app_media').select('id,object_path,mime_type,size_bytes,created_at,received_at,bound_at,purged_at').eq('id',id).eq('owner_id',user.id).maybeSingle();const d=result.data;
   if(result.error||!d||d.purged_at||d.bound_at||Date.parse(d.created_at)<Date.now()-7200000)throw new HttpError(404,'Upload is unavailable.');
   if(!d.received_at){const file=await admin.storage.from(bucket).download(d.object_path);if(file.error)throw new HttpError(409,'Upload the photo first.');const bytes=new Uint8Array(await file.data.arrayBuffer());if(bytes.length!==d.size_bytes||!validImage(bytes,d.mime_type)){await admin.storage.from(bucket).remove([d.object_path]);throw new HttpError(400,'The file is not a supported image.');}}
   return jsonResponse({data:await rpc(admin,user.id,'complete_media',body)},200,req);
  }
  if(action==='read_social_media'){
   await consumeLimit(admin,`user:${user.id}`,'media:read');
   const post=await admin.from('social_posts').select('author_id').eq('media_id',uuid(body.id)).eq('status','published').maybeSingle();
   if(post.error||!post.data)throw new HttpError(404,'Photo unavailable.');
   const photo=await admin.from('app_media').select('object_path').eq('id',uuid(body.id)).eq('owner_id',post.data.author_id).eq('purpose','social').not('received_at','is',null).is('purged_at',null).maybeSingle();
   if(photo.error||!photo.data)throw new HttpError(404,'Photo unavailable.');
   const blocked=await admin.from('user_blocks').select('blocker_id').or(`and(blocker_id.eq.${user.id},blocked_id.eq.${post.data.author_id}),and(blocker_id.eq.${post.data.author_id},blocked_id.eq.${user.id})`).limit(1);
   if(blocked.error||blocked.data?.length)throw new HttpError(404,'Photo unavailable.');
   const signed=await admin.storage.from(bucket).createSignedUrl(photo.data.object_path,120);
   if(signed.error)throw new HttpError(404,'Photo expired or unavailable.');
   return jsonResponse({data:{url:signed.data.signedUrl}},200,req);
  }
  if(action==='read_sponsor_media'){
   await consumeLimit(admin,`user:${user.id}`,'media:read');
   const request=await admin.from('sponsor_requests').select('id,sponsor_id,status,published_at,photo_id').eq('id',uuid(body.id)).maybeSingle();
   if(request.error||!request.data||!request.data.photo_id)throw new HttpError(404,'Photo unavailable.');
   const isPublic=['approved','fulfilled'].includes(request.data.status)&&Boolean(request.data.published_at);
   const isOwner=request.data.sponsor_id===user.id;
   let isReview=false;
   if(!isPublic&&!isOwner){
    requireStaffSession(roles,aal);
    if(!roles.includes('admin'))throw new HttpError(403,'Photo unavailable.');
    isReview=true;
   }else if(!isOwner){
    const blocked=await admin.from('user_blocks').select('blocker_id').or(`and(blocker_id.eq.${user.id},blocked_id.eq.${request.data.sponsor_id}),and(blocker_id.eq.${request.data.sponsor_id},blocked_id.eq.${user.id})`).limit(1);
    if(blocked.error||blocked.data?.length)throw new HttpError(404,'Photo unavailable.');
   }
   const photo=await admin.from('app_media').select('object_path').eq('id',request.data.photo_id).eq('owner_id',request.data.sponsor_id).eq('purpose','sponsor').not('received_at','is',null).is('purged_at',null).maybeSingle();
   if(photo.error||!photo.data)throw new HttpError(404,'Photo unavailable.');
   if(isReview)await admin.from('audit_events').insert({actor_user_id:user.id,action:'sponsor_photo_viewed',target_type:'sponsor_request',target_id:request.data.id});
   const signed=await admin.storage.from(bucket).createSignedUrl(photo.data.object_path,120);
   if(signed.error)throw new HttpError(404,'Photo expired or unavailable.');
   return jsonResponse({data:{url:signed.data.signedUrl}},200,req);
  }
  if(action==='read_media'||action==='news_photo'){
   if(action==='news_photo'){
    const row=await admin.from('news_articles').select('submission_id').eq('id',uuid(body.id)).in('status',['published','corrected']).maybeSingle();
    if(row.error||!row.data)throw new HttpError(404,'Photo unavailable.');
    const story=await admin.from('news_submissions').select('photo_id').eq('id',row.data.submission_id).single();if(story.error||!story.data?.photo_id)throw new HttpError(404,'This story has no photo.');body.id=story.data.photo_id;
   }
   await consumeLimit(admin,`user:${user.id}`,'media:read');const data=await rpc(admin,user.id,'media_access',body);
   // Unpublished editorial evidence is restricted to MFA-verified staff.
   const photo=await admin.from('app_media').select('purpose,owner_id').eq('id',uuid(body.id)).single();if(photo.error)throw new HttpError(404,'Photo unavailable.');
   if(photo.data.purpose==='news'&&photo.data.owner_id!==user.id&&roles.some(r=>['admin','editor'].includes(r))){requireStaffSession(roles,aal);}
   const signed=await admin.storage.from(bucket).createSignedUrl(data.path,120);if(signed.error)throw new HttpError(404,'Photo expired or unavailable.');return jsonResponse({data:{url:signed.data.signedUrl}},200,req);
  }
  if(action==='push_status')return jsonResponse({data:{configured:Boolean(Deno.env.get('FCM_SERVICE_ACCOUNT'))}},200,req);
  if(action==='register_device'){
   const id=uuid(body.id),token=text(body.token,20,4096);const session=JSON.parse(atob(req.headers.get('Authorization')!.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).session_id;
   const result=await admin.rpc('register_push_device',{p_user:user.id,p_id:id,p_session:session,p_token:token});if(result.error)throw new HttpError(409,'Device registration could not be saved.');return jsonResponse({data:{saved:true}},200,req);
  }
  if(action==='disable_device'){const result=await admin.from('push_devices').update({enabled:false}).eq('id',uuid(body.id)).eq('user_id',user.id);if(result.error)throw new HttpError(503,'Device setting could not be saved.');return jsonResponse({data:{saved:true}},200,req);}
  if(action==='inbox'){
   if(body.updatedAfter&&body.before)throw new HttpError(400,'Invalid page cursor.');
   const syncedAt=new Date().toISOString();
   const blocked=new Set(await blockedPeerIds(admin,user.id));
   let threads:any[]=[];
   if(body.updatedAfter){
    const result=await admin.from('chat_threads').select('id,requester_id,recipient_id,status,updated_at')
     .or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`).gt('updated_at',body.updatedAfter)
     .order('updated_at',{ascending:false}).order('id',{ascending:false}).limit(200);
    if(result.error)throw new HttpError(503,'Conversations could not be loaded.');
    threads=Array.isArray(result.data)?result.data:[];
   }else{
    const result=await rpc(admin,user.id,'inbox',body);
    threads=Array.isArray(result?.threads)?result.threads:[];
   }
   threads=threads.filter((t:any)=>{const peer=t.requester_id===user.id?t.recipient_id:t.requester_id;return !blocked.has(peer);});
   return jsonResponse({data:{threads:await enrichInbox(admin,user.id,threads),blockedPeerIds:Array.from(blocked),syncedAt,delta:Boolean(body.updatedAfter)}},200,req);
  }
  if(action==='messages'){
   if(body.after){
    if(body.before)throw new HttpError(400,'Invalid page cursor.');
    const threadId=typeof body.threadId==='string'&&body.threadId?body.threadId:null;
    const communityId=typeof body.communityId==='string'&&body.communityId?body.communityId:null;
    if((threadId?1:0)+(communityId?1:0)!==1)throw new HttpError(400,'Invalid reference.');
    const allowed=threadId?await canReadThread(admin,user.id,threadId):await canReadCommunity(admin,user.id,communityId!);
    if(!allowed)throw new HttpError(403,'This action is unavailable. Check permissions, membership, attachment and conversation status.');
    const blocked=new Set(await blockedPeerIds(admin,user.id));
    let query=admin.from('chat_messages').select('id,sender_id,body,media_id,created_at').is('hidden_at',null);
    if(threadId)query=query.eq('thread_id',threadId);else query=query.eq('community_id',communityId);
    if(body.afterId)query=query.or(`created_at.gt.${body.after},and(created_at.eq.${body.after},id.gt.${body.afterId})`);else query=query.gt('created_at',body.after);
    const result=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(200);
    if(result.error)throw new HttpError(503,'Messages could not be loaded.');
    const rows=(Array.isArray(result.data)?result.data:[]).filter((m:any)=>!blocked.has(m.sender_id));
    return jsonResponse({data:await enrichMessages(admin,user.id,rows)},200,req);
   }
   const result=await rpc(admin,user.id,'messages',body);
   return jsonResponse({data:await enrichMessages(admin,user.id,result)},200,req);
  }
  return jsonResponse({data:await rpc(admin,user.id,action,body)},200,req);
 }catch(error){return handleError(error,req);}
});
