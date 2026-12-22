const bucket='app-photos';
const encode=(value:string)=>btoa(value).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
async function accessToken(service:{client_email:string;private_key:string}){
 const now=Math.floor(Date.now()/1000);const head=encode(JSON.stringify({alg:'RS256',typ:'JWT'}));const body=encode(JSON.stringify({iss:service.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
 const pem=service.private_key.replace(/-----[^-]+-----/g,'').replace(/\s/g,'');const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const signature=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(`${head}.${body}`)));
 const assertion=`${head}.${body}.${encode(String.fromCharCode(...signature))}`;
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(8000)});const result=await response.json();if(!response.ok||!result.access_token)throw new Error('Push provider authentication failed.');return result.access_token as string;
}
export async function runMaintenance(admin:any){
 let removed=0,failures=0,sent=0;const deadline=Date.now()+35000;
 const now=new Date().toISOString();
 const photos=await admin.rpc('app_media_cleanup_candidates');if(photos.error)throw new Error('Photo cleanup unavailable.');
 for(const row of photos.data??[]){const removedFile=await admin.storage.from(bucket).remove([row.object_path]);if(removedFile.error){failures++;continue;}const update=await admin.from('app_media').update({purged_at:now}).eq('id',row.id);if(update.error)failures++;else removed++;}
 const queue=await admin.from('media_cleanup').select('object_path').lte('not_before',now).limit(20);if(queue.error)throw new Error('Photo cleanup queue unavailable.');
 for(const row of queue.data??[]){const deleted=await admin.storage.from(bucket).remove([row.object_path]);if(deleted.error){failures++;continue;}const clear=await admin.from('media_cleanup').delete().eq('object_path',row.object_path);if(clear.error)failures++;else removed++;}
 const raw=Deno.env.get('FCM_SERVICE_ACCOUNT');
 // Configuration is opt-in. No delivery is claimed when the provider is absent.
 if(raw){
  const service=JSON.parse(raw);if(!/^[a-z][a-z0-9-]{4,62}$/.test(service.project_id??''))throw new Error('Push project configuration is invalid.');
  const token=await accessToken(service);const batch=await admin.rpc('claim_push_batch');if(batch.error)throw new Error('Push queue unavailable.');
  for(const item of batch.data??[]){
   if(Date.now()>deadline)break;
   const channelId=item.kind==='chat'?'signal_messages':item.kind==='admin'||item.kind==='review'?'signal_account':item.kind==='reminder'?'signal_reminders':'signal_activity';
   const devices=await admin.from('push_devices').select('id,token,session_id').eq('user_id',item.userId).eq('enabled',true).limit(3);if(devices.error)throw new Error('Device lookup failed.');let retry=false,accepted=0;
   for(const device of devices.data??[]){
    if(Date.now()>deadline){retry=true;break;}
    const access=await admin.rpc('get_api_access',{p_user_id:item.userId,p_session_id:device.session_id});if(access.error){retry=true;continue;}if(!access.data?.active){await admin.from('push_devices').update({enabled:false}).eq('id',device.id);continue;}
    try{
     const response=await fetch(`https://fcm.googleapis.com/v1/projects/${service.project_id}/messages:send`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({message:{token:device.token,notification:{title:'Project Signal',body:'You have a new update. Open the app to view it.'},data:{notificationId:item.notificationId},android:{priority:channelId==='signal_messages'||channelId==='signal_account'?'HIGH':'NORMAL',ttl:'3600s',collapse_key:channelId,notification:{channel_id:channelId,icon:'ic_stat_signal'}}}}),signal:AbortSignal.timeout(5000)});
     const result=await response.json();const unregistered=result.error?.details?.some((d:any)=>d.errorCode==='UNREGISTERED');
     if(unregistered)await admin.from('push_devices').update({enabled:false}).eq('id',device.id);
     else if(!response.ok)retry=true;else accepted++;
    }catch{retry=true;}
   }
   const status=retry?(item.attempts>=5?'failed':'pending'):accepted>0?'sent':'skipped';
   const saved=await admin.from('push_outbox').update({status,next_attempt_at:new Date(Date.now()+Math.min(3600000,60000*2**item.attempts)).toISOString()}).eq('id',item.id);if(saved.error)failures++;else if(status==='sent')sent++;else failures++;
  }
 }
 // Expired inbox items and provider queue entries are deleted in small batches.
 const expired=await admin.from('app_notifications').select('id').lt('created_at',new Date(Date.now()-90*86400000).toISOString()).limit(100);if(expired.error)throw new Error('Notification expiry unavailable.');
 if(expired.data?.length){const deletion=await admin.from('app_notifications').delete().in('id',expired.data.map((n:any)=>n.id));if(deletion.error)failures++;}
 const audit=await admin.from('audit_events').insert({action:'messaging_maintenance_run',target_type:'messaging',metadata:{removed,failures,sent,pushConfigured:Boolean(raw)}});if(audit.error)throw new Error('Maintenance audit failed.');
 return {removed,failures,sent,pushConfigured:Boolean(raw)};
}
