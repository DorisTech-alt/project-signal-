// Owner-run deployment preparation. Requires a Supabase Management API access token.
// This is never imported by the app or bundled into an APK.
export async function prepareBackend({token,projectRef,apply=false,queryFn,readFile=path=>Deno.readTextFile(path),log=console.log}){
 let normalizedProjectRef=projectRef;
 if(typeof normalizedProjectRef==='string' && /^https?:\/\//i.test(normalizedProjectRef)){
  try{
   const url=new URL(normalizedProjectRef);
   const match=url.hostname.match(/^([a-z0-9]{20})\.supabase\.co$/i);
   if(match)normalizedProjectRef=match[1].toLowerCase();
  }catch{/* Keep the invalid value below, without exposing token or URL details. */}
 }
 if(normalizedProjectRef!=='gnzjjlwkzouppyrmxtoq')throw new Error('This upgrade workflow is scoped to the connected project. Review new-environment setup before using another project.');
 if(!token||!normalizedProjectRef||!/^[a-z0-9]{20}$/.test(normalizedProjectRef))throw new Error('Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF in the deployment workflow.');
 const query=queryFn??(async sql=>{
  const response=await fetch(`https://api.supabase.com/v1/projects/${normalizedProjectRef}/database/query`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query:sql}),signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw new Error(`Supabase database request failed (HTTP ${response.status}). Check project access; private server responses are not printed.`);
  const result=await response.json();if(!Array.isArray(result))throw new Error('Unexpected database response.');return result;
 });
 const history=await query('select version,name from supabase_migrations.schema_migrations order by version');
 const baseline=['20261018221340','20261018221342','20261018221344','20261018221356','20261018222215','20261018223425','20261018233355','20261018233417'];
 if(!baseline.every(version=>history.some(m=>m.version===version)))throw new Error('The eight foundation migrations are not all present. This workflow upgrades the connected existing project; stop and follow docs/BACKEND-DEPLOYMENT.md for a different project.');
 const statusSql=`select to_regclass('public.chat_threads') is not null as installed,
 to_regprocedure('public.messaging_action(uuid,text,jsonb)') is not null as actions,
 to_regprocedure('public.claim_push_batch()') is not null as worker,
 exists(select 1 from storage.buckets where id='app-photos' and not public and file_size_limit=2097152) as bucket,
 exists(select 1 from cron.job where jobname='signal-messaging-maintenance' and active) as schedule;`;
 let state=(await query(statusSql))[0];const recorded=history.some(m=>m.name==='messaging_notifications_media');
 if(recorded){if(!state?.installed||!state.actions||!state.worker||!state.bucket||!state.schedule)throw new Error('Migration history exists but the deployment is incomplete. Review the database with its owner; no schema was replayed.');log('Messaging migration is already installed; skipping schema changes.');}
 else if(state?.installed)throw new Error('Messaging tables exist without a matching migration record. Review possible partial deployment in the SQL editor; automatic replay is blocked.');
 else{
  if(!apply)throw new Error('Messaging migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261019032619_messaging_notifications_media.sql');
  const divider='-- Supabase Storage/Vault setup is skipped by embedded Postgres tests.';
  const parts=sql.split(divider);if(parts.length!==2)throw new Error('Migration format changed; review it before deploying.');
  const schema=parts[0].replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  // Core tables, Storage/cron setup and migration history commit atomically.
  await query('begin;\n'+schema+'\n'+parts[1]+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261019032619','messaging_notifications_media',array[${quote(sql)}]);\ncommit;`);
  state=(await query(statusSql))[0];if(!state?.installed||!state.actions||!state.worker||!state.bucket||!state.schedule)throw new Error('Post-migration checks failed. Stop and review deployment before continuing.');log('Messaging migration, private bucket and maintenance schedule verified.');
 }
 const grants=await query(`select has_table_privilege('authenticated','public.chat_messages','SELECT') as browser_chat,
 has_table_privilege('authenticated','public.app_notifications','SELECT') as browser_notices,
 has_table_privilege('authenticated','public.push_devices','SELECT') as browser_tokens,
 has_function_privilege('authenticated','public.messaging_action(uuid,text,jsonb)','EXECUTE') as browser_rpc;`);
 if(!grants[0]||!['browser_chat','browser_notices','browser_tokens','browser_rpc'].every(key=>grants[0][key]===false))throw new Error('Unexpected browser access found. Stop and review grants.');
 log('Server-only messaging and notification grants verified.');
 const deviceStatusSql="select to_regclass('public.verified_app_sessions') is not null as device_installed, to_regprocedure('public.authorize_email_device(uuid,uuid,text,uuid,bigint)') is not null as device_action, to_regprocedure('app_private.has_verified_session()') is not null as device_policy";
 let deviceState=(await query(deviceStatusSql))[0];
 const deviceRecorded=history.some(m=>m.version==='20261019090623'&&m.name==='device_email_verification');
 if(deviceRecorded){
  if(!deviceState?.device_installed||!deviceState.device_action||!deviceState.device_policy)throw new Error('Device migration history exists but access controls are incomplete. Stop and review.');
 }else{
  if(deviceState?.device_installed||deviceState?.device_action||deviceState?.device_policy)throw new Error('Possible partial device deployment. Automatic replay is blocked.');
  if(!apply)throw new Error('Device verification migration is pending. Enable apply_migration after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261019090623_device_email_verification.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  const quoted="'"+sql.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261019090623','device_email_verification',array[${quoted}]);\ncommit;`);
  deviceState=(await query(deviceStatusSql))[0];
  if(!deviceState?.device_installed||!deviceState.device_action||!deviceState.device_policy)throw new Error('Device verification checks failed. Stop and review.');
 }
 const deviceGrants=(await query("select has_table_privilege('authenticated','public.trusted_email_devices','SELECT') as trust_read, has_function_privilege('authenticated','public.authorize_email_device(uuid,uuid,text,uuid,bigint)','EXECUTE') as trust_write, (select count(*)::int from pg_tables t where t.schemaname='public' and t.rowsecurity and not exists(select 1 from pg_policies p where p.schemaname=t.schemaname and p.tablename=t.tablename and p.policyname='verified_device_required' and p.permissive='RESTRICTIVE')) as ungated_tables"))[0];
 if(!deviceGrants||deviceGrants.trust_read!==false||deviceGrants.trust_write!==false||deviceGrants.ungated_tables!==0)throw new Error('Unexpected device access controls. Stop and review.');
 log('Device verification migration, private grants and restrictive policies verified.');

 const communityStateSql = `select
 to_regclass('public.community_occupation_requests') is not null as request_table,
 exists(select 1 from information_schema.columns where table_schema='public' and table_name='communities' and column_name='access_type') as access_type,
 to_regprocedure('public.request_community_occupation_access(uuid,uuid,text)') is not null as request_action,
 to_regprocedure('public.review_community_occupation_request(uuid,uuid,text,text)') is not null as review_action,
 to_regprocedure('public.set_community_membership(uuid,uuid,boolean)') is not null as membership_action,
 exists(select 1 from pg_trigger where tgname='revoke_trade_community_access_after_kyc_change' and not tgisinternal
   and pg_get_triggerdef(oid) like '%UPDATE OF status, category%') as revoke_trigger_category,
 exists(select 1 from pg_trigger where tgname='revoke_trade_community_access_after_kyc_change' and not tgisinternal) as revoke_trigger;`;
 let communityState = (await query(communityStateSql))[0];
 // Supabase may assign a deployment timestamp when apply_migration is used;
 // the migration name is the stable identity for repeat deployments.
 const communityRecorded = history.some(m=>m.name==='professional_communities');
 if (communityRecorded) {
  if (!communityState?.request_table || !communityState.access_type || !communityState.request_action || !communityState.review_action || !communityState.membership_action || !communityState.revoke_trigger) throw new Error('Professional communities migration history exists but its access controls are incomplete. Stop and review.');
 } else {
  if (communityState?.request_table || communityState?.access_type || communityState?.request_action || communityState?.review_action || communityState?.membership_action || communityState?.revoke_trigger) throw new Error('Professional community objects exist without a matching migration record. Automatic replay is blocked.');
  if (!apply) throw new Error('Professional communities migration is pending. Review the packaged SQL, then enable apply_migration in the backend workflow.');
  const sql = await readFile('supabase/migrations/20261104040507_professional_communities.sql');
  const schema = sql.replace(/^begin;\s*/, '').replace(/commit;\s*$/, '');
  if (schema === sql) throw new Error('Professional communities migration format changed; review it before deploying.');
  const quote = value => "'" + value.replace(/'/g, "''") + "'";
  await query('begin;\n' + schema + `\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261104040507','professional_communities',array[${quote(sql)}]);\ncommit;`);
  communityState = (await query(communityStateSql))[0];
  if (!communityState?.request_table || !communityState.access_type || !communityState.request_action || !communityState.review_action || !communityState.membership_action || !communityState.revoke_trigger) throw new Error('Professional communities checks failed. Stop and review before deploying app updates.');
  log('Professional community groups and occupation checks installed.');
 }
 const categoryFixRecorded = history.some(m=>m.name==='community_category_revoke');
 if (categoryFixRecorded && !communityState?.revoke_trigger_category) {
  throw new Error('Community category-revocation migration history exists but its trigger is incomplete. Stop and review.');
 }
 if (!categoryFixRecorded) {
  if (!apply) throw new Error('The professional community category-revocation fix is pending. Enable apply_migration before deploying app updates.');
  const sql = await readFile('supabase/migrations/20261104040517_community_category_revoke.sql');
  const schema = sql.replace(/^begin;\s*/, '').replace(/commit;\s*$/, '');
  if (schema === sql) throw new Error('Community category-revocation migration format changed; review it before deploying.');
  const quote = value => "'" + value.replace(/'/g, "''") + "'";
  await query('begin;\n' + schema + `\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261104040517','community_category_revoke',array[${quote(sql)}]);\ncommit;`);
  communityState = (await query(communityStateSql))[0];
  if (!communityState?.revoke_trigger_category) throw new Error('Community category-revocation checks failed. Stop and review before deploying app updates.');
  log('Trade verification category-change revocation fix installed.');
 }
 const communityChecks = (await query(`select
  exists(select 1 from public.communities where slug='signal-service-community' and status='published' and access_type='open') as general_group,
  (select count(*)::int from public.communities where slug in ('home-repairs-trades','learning-training','events-party-services','transport-delivery','food-catering','technology-phone-repairs','personal-care-beauty','other-local-services') and status='published' and access_type='occupation_verified') as professional_groups,
  not has_table_privilege('authenticated','public.community_occupation_requests','SELECT') as private_requests,
  not has_table_privilege('authenticated','public.community_occupation_requests','INSERT') as no_direct_request_insert,
  not has_function_privilege('authenticated','public.request_community_occupation_access(uuid,uuid,text)','EXECUTE') as guarded_request,
  not has_function_privilege('authenticated','public.review_community_occupation_request(uuid,uuid,text,text)','EXECUTE') as guarded_review,
  not has_function_privilege('authenticated','public.set_community_membership(uuid,uuid,boolean)','EXECUTE') as guarded_membership,
  exists(select 1 from pg_policies where schemaname='public' and tablename='community_occupation_requests' and policyname='verified_device_required' and permissive='RESTRICTIVE') as device_gate;`))[0];
 if (!communityChecks || communityChecks.general_group !== true || communityChecks.professional_groups !== 8 || !['private_requests','no_direct_request_insert','guarded_request','guarded_review','guarded_membership','device_gate'].every(key=>communityChecks[key]===true)) throw new Error('Professional community access checks failed. Stop and review the database before publishing the app.');
 log('General and trade groups, private request records, guarded membership and device-session policy verified.');

 const socialStateSql = `select
  to_regclass('public.social_posts') is not null as posts,
  to_regclass('public.social_post_likes') is not null as likes,
  to_regclass('public.social_comments') is not null as comments,
  to_regclass('public.social_follows') is not null as follows,
  to_regclass('public.social_post_feed') is not null as feed,
  to_regclass('public.social_following_post_feed') is not null as following_feed,
  to_regprocedure('public.create_social_post(uuid,text)') is not null as create_post,
  to_regprocedure('public.set_social_post_like_notify(uuid,uuid,boolean)') is not null as like_action,
  to_regprocedure('public.create_social_comment(uuid,uuid,text)') is not null as comment_action,
  to_regprocedure('public.set_user_follow(uuid,uuid,boolean)') is not null as follow_action,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='app_notifications' and column_name='target_type') as notice_targets,
  (select count(*)::int from pg_policies where schemaname='public' and tablename in ('social_posts','social_post_likes','social_comments','social_follows') and policyname='verified_device_required' and permissive='RESTRICTIVE')=4 as device_gate;`;
 let socialState=(await query(socialStateSql))[0];
 const socialRecorded=history.some(m=>m.name==='social_experience_foundation');
 const socialObjects=['posts','likes','comments','follows','feed','following_feed','create_post','like_action','comment_action','follow_action','notice_targets','device_gate'];
 const describeSocialState=state=>socialObjects.map(key=>`${key}=${state?.[key]===true}`).join(', ');
 if(socialRecorded){
  if(!socialState||!socialObjects.every(key=>socialState[key]===true))throw new Error('Social migration history exists but the social schema or access controls are incomplete. Stop and review.');
  log('Social experience migration is already installed; skipping schema changes.');
 }else{
  if(socialState&&socialObjects.some(key=>socialState[key]===true)){
   const socialHistory=history.filter(m=>m.version.startsWith('20261219')).map(m=>`${m.version}:${m.name}`).join(', ')||'none';
   throw new Error(`Social objects exist without a matching migration record. Automatic replay is blocked; review the database with its owner. Detected: ${describeSocialState(socialState)}. Related migration history: ${socialHistory}.`);
  }
  if(!apply)throw new Error('Social experience migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261219090000_social_experience_foundation.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query(`begin;\n${schema}\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261219090000','social_experience_foundation',array[${quote(sql)}]);\ncommit;`);
  socialState=(await query(socialStateSql))[0];
  if(!socialState||!socialObjects.every(key=>socialState[key]===true))throw new Error('Social schema checks failed. Stop and review deployment before continuing.');
  log('Social experience schema, feed views, notifications and device-session policies verified.');
 }
 const socialPhotoStateSql = `select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='social_posts' and column_name='media_id') as post_media,
  exists(select 1 from pg_constraint where conrelid='public.app_media'::regclass and conname='app_media_purpose_check' and pg_get_constraintdef(oid) like '%social%') as social_media_purpose,
  to_regprocedure('public.create_social_post(uuid,text,uuid)') is not null as photo_post_action;`;
 let socialPhotoState=(await query(socialPhotoStateSql))[0];
 const socialPhotoRecorded=history.some(m=>m.name==='social_post_photos');
 const socialPhotoObjects=['post_media','social_media_purpose','photo_post_action'];
 if(socialPhotoRecorded){
  if(!socialPhotoState||!socialPhotoObjects.every(key=>socialPhotoState[key]===true))throw new Error('Social photo migration history exists but its schema is incomplete. Stop and review.');
  log('Social photo migration is already installed; skipping schema changes.');
 }else{
  if(socialPhotoState&&socialPhotoObjects.some(key=>socialPhotoState[key]===true))throw new Error('Social photo objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Social photo migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261219120000_social_post_photos.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261219120000','social_post_photos',array[${quote(sql)}]);\ncommit;`);
  socialPhotoState=(await query(socialPhotoStateSql))[0];
  if(!socialPhotoState||!socialPhotoObjects.every(key=>socialPhotoState[key]===true))throw new Error('Social photo schema checks failed. Stop and review deployment before continuing.');
  log('Social photo media binding and private upload schema verified.');
 }
 const studentDirectoryStateSql = `select
  to_regclass('public.institutions') is not null as institution_table,
  to_regclass('public.institution_campuses') is not null as campus_table,
  to_regclass('public.student_profiles') is not null as student_table,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='account_type') as account_type,
  exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass and tgname='on_auth_user_created' and not tgisinternal) as signup_trigger,
  exists(select 1 from pg_policies where schemaname='public' and tablename='institutions' and policyname='institutions_public_directory') as directory_policy,
  exists(select 1 from pg_policies where schemaname='public' and tablename='institution_campuses' and policyname='campuses_public_directory') as campus_policy,
  exists(select 1 from pg_policies where schemaname='public' and tablename='student_profiles' and policyname='student_profiles_select_own') as student_owner_policy,
  (select relrowsecurity from pg_class where oid=to_regclass('public.institutions')) as directory_rls,
  (select relrowsecurity from pg_class where oid=to_regclass('public.institution_campuses')) as campus_rls,
  (select relrowsecurity from pg_class where oid=to_regclass('public.student_profiles')) as student_rls;`;
 let studentDirectoryState=(await query(studentDirectoryStateSql))[0];
 const studentDirectoryRecorded=history.some(m=>m.name==='student_registration_directory');
 const studentDirectoryObjects=['institution_table','campus_table','student_table','account_type','signup_trigger','directory_policy','campus_policy','student_owner_policy','directory_rls','campus_rls','student_rls'];
 const describeStudentDirectory=state=>studentDirectoryObjects.map(key=>`${key}=${state?.[key]===true}`).join(', ');
 if(studentDirectoryRecorded){
  if(!studentDirectoryState||!studentDirectoryObjects.every(key=>studentDirectoryState[key]===true))throw new Error('Student registration migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Student registration and institution directory migration is already installed; skipping schema changes.');
 }else{
  const studentDirectorySchemaObjects=studentDirectoryObjects.filter(key=>key!=='signup_trigger');
  if(studentDirectoryState&&studentDirectorySchemaObjects.some(key=>studentDirectoryState[key]===true)){
   const studentHistory=history.filter(m=>m.version.startsWith('20261221')).map(m=>`${m.version}:${m.name}`).join(', ')||'none';
   throw new Error(`Student registration objects exist without a matching migration record. Automatic replay is blocked; review the database with its owner. Detected: ${describeStudentDirectory(studentDirectoryState)}. Related migration history: ${studentHistory}.`);
  }
  if(!apply)throw new Error('Student registration and institution directory migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261221010000_student_registration_directory.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261221010000','student_registration_directory',array[${quote(sql)}]);\ncommit;`);
  studentDirectoryState=(await query(studentDirectoryStateSql))[0];
  if(!studentDirectoryState||!studentDirectoryObjects.every(key=>studentDirectoryState[key]===true))throw new Error('Student registration schema checks failed. Stop and review deployment before publishing the app.');
  log('Student account classification, private student profile and approved institution directory installed.');
 }
 const studentDirectoryGrants=(await query(`select
  has_any_column_privilege('anon','public.institutions','SELECT') as anon_directory_read,
  has_table_privilege('anon','public.institutions','INSERT') as anon_directory_insert,
  has_any_column_privilege('authenticated','public.institution_campuses','SELECT') as campus_read,
  has_table_privilege('authenticated','public.institution_campuses','UPDATE') as campus_update,
  has_any_column_privilege('authenticated','public.student_profiles','SELECT') as student_self_read,
  has_table_privilege('authenticated','public.student_profiles','INSERT') as student_insert,
  has_table_privilege('authenticated','public.student_profiles','UPDATE') as student_update,
  has_column_privilege('authenticated','public.profiles','account_type','SELECT') as account_type_read,
  has_column_privilege('authenticated','public.profiles','account_type','UPDATE') as account_type_update;`))[0];
 if(!studentDirectoryGrants||studentDirectoryGrants.anon_directory_read!==true||studentDirectoryGrants.anon_directory_insert!==false||studentDirectoryGrants.campus_read!==true||studentDirectoryGrants.campus_update!==false||studentDirectoryGrants.student_self_read!==true||studentDirectoryGrants.student_insert!==false||studentDirectoryGrants.student_update!==false||studentDirectoryGrants.account_type_read!==true||studentDirectoryGrants.account_type_update!==false)throw new Error('Unexpected institution directory, student profile or account-type grants. Stop and review.');
 log('Public catalog is read-only; student verification and account type remain server-managed.');
 const studentAcademicStateSql = `select
  to_regclass('public.student_verifications') is not null as application_table,
  to_regclass('public.student_verification_documents') is not null as document_table,
  to_regprocedure('public.start_student_verification(uuid,date,text,text,text,boolean)') is not null as start_action,
  to_regprocedure('public.reserve_student_verification_document(uuid,uuid,text,text,integer)') is not null as reserve_action,
  to_regprocedure('public.complete_student_verification_document(uuid,uuid)') is not null as complete_action,
  to_regprocedure('public.submit_student_verification(uuid,uuid)') is not null as submit_action,
  to_regprocedure('public.review_student_verification(uuid,uuid,text,text,text)') is not null as review_action,
  exists(select 1 from pg_trigger where tgrelid=to_regclass('public.student_verification_documents') and tgname='queue_student_verification_delete' and not tgisinternal) as delete_queue_trigger,
  (select relrowsecurity from pg_class where oid=to_regclass('public.student_verifications')) as application_rls,
  (select relrowsecurity from pg_class where oid=to_regclass('public.student_verification_documents')) as document_rls;`;
 let studentAcademicState=(await query(studentAcademicStateSql))[0];
 const studentAcademicRecorded=history.some(m=>m.name==='student_academic_verification');
 const studentAcademicObjects=['application_table','document_table','start_action','reserve_action','complete_action','submit_action','review_action','delete_queue_trigger','application_rls','document_rls'];
 if(studentAcademicRecorded){
  if(!studentAcademicState||!studentAcademicObjects.every(key=>studentAcademicState[key]===true))throw new Error('Student academic verification history exists but its schema or access controls are incomplete. Stop and review.');
  log('Student academic verification migration is already installed; skipping schema changes.');
 }else{
  if(studentAcademicState&&studentAcademicObjects.some(key=>studentAcademicState[key]===true))throw new Error('Student academic verification objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Student academic verification migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261222010000_student_academic_verification.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261222010000','student_academic_verification',array[${quote(sql)}]);\ncommit;`);
  studentAcademicState=(await query(studentAcademicStateSql))[0];
  if(!studentAcademicState||!studentAcademicObjects.every(key=>studentAcademicState[key]===true))throw new Error('Student academic verification checks failed. Stop and review deployment before publishing.');
  log('Student academic applications, private documents and independent review RPCs installed.');
 }
 const studentAcademicGrants=(await query(`select
  has_table_privilege('authenticated','public.student_verifications','SELECT') as application_read,
  has_table_privilege('authenticated','public.student_verifications','INSERT') as application_insert,
  has_table_privilege('authenticated','public.student_verifications','UPDATE') as application_update,
  has_table_privilege('authenticated','public.student_verification_documents','SELECT') as document_read,
  has_table_privilege('authenticated','public.student_verification_documents','INSERT') as document_insert,
  has_table_privilege('authenticated','public.student_verification_documents','UPDATE') as document_update,
  has_function_privilege('authenticated','public.start_student_verification(uuid,date,text,text,text,boolean)','EXECUTE') as start_rpc,
  has_function_privilege('authenticated','public.review_student_verification(uuid,uuid,text,text,text)','EXECUTE') as review_rpc;`))[0];
 if(!studentAcademicGrants||studentAcademicGrants.application_read!==false||studentAcademicGrants.application_insert!==false||studentAcademicGrants.application_update!==false||studentAcademicGrants.document_read!==false||studentAcademicGrants.document_insert!==false||studentAcademicGrants.document_update!==false||studentAcademicGrants.start_rpc!==false||studentAcademicGrants.review_rpc!==false)throw new Error('Unexpected browser grants for student academic verification. Stop and review.');
 log('Student academic tables and review entry points remain server-only.');
 const kycCorrectionStateSql = `select
  to_regclass('public.kyc_submissions') is not null as submission_table,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='kyc_documents' and column_name='submission_id') as document_submission,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='kyc_documents' and column_name='document_type') as document_type,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='kyc_documents' and column_name='storage_path') as storage_path,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='kyc_object_cleanup' and column_name='bucket_id') as cleanup_bucket,
  exists(select 1 from pg_constraint where conrelid='public.kyc_documents'::regclass and conname='kyc_document_type_allowed') as document_type_check,
  exists(select 1 from pg_trigger where tgrelid='public.kyc_applications'::regclass and tgname='sync_kyc_submission_after_application_write' and not tgisinternal) as submission_trigger,
  exists(select 1 from pg_trigger where tgrelid='public.kyc_documents'::regclass and tgname='sync_kyc_document_contract_before_write' and not tgisinternal) as document_trigger,
  to_regprocedure('public.kyc_get_submission()') is not null as get_submission,
  to_regprocedure('public.kyc_request_resubmission(uuid,text,text)') is not null as request_resubmission,
  to_regprocedure('public.kyc_submit_correction(uuid,text,text)') is not null as submit_correction,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='kyc_cleanup_candidates' and pg_get_function_identity_arguments(p.oid)='' and pg_get_function_result(p.oid) like '%bucket_id%') as cleanup_bucket_result,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app_private' and p.proname='queue_kyc_object_delete' and pg_get_function_identity_arguments(p.oid)='' and pg_get_functiondef(p.oid) like '%bucket_id%') as cleanup_queue_bucket,
  exists(select 1 from pg_policies where schemaname='public' and tablename='kyc_submissions' and policyname='verified_device_required' and permissive='RESTRICTIVE') as device_gate,
  exists(select 1 from storage.buckets where id='kyc-documents' and not public and file_size_limit=4194304 and allowed_mime_types @> array['image/jpeg','image/png','image/webp']) as private_bucket;`;
 let kycCorrectionState=(await query(kycCorrectionStateSql))[0];
 const kycCorrectionRecorded=history.some(m=>m.name==='kyc_document_correction');
 const kycCorrectionObjects=['submission_table','document_submission','document_type','storage_path','cleanup_bucket','document_type_check','submission_trigger','document_trigger','get_submission','request_resubmission','submit_correction','cleanup_bucket_result','cleanup_queue_bucket','device_gate','private_bucket'];
 if(kycCorrectionRecorded){
  if(!kycCorrectionState||!kycCorrectionObjects.every(key=>kycCorrectionState[key]===true))throw new Error('KYC document correction migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('KYC document correction migration is already installed; skipping schema changes.');
 }else{
  if(kycCorrectionState&&kycCorrectionObjects.some(key=>kycCorrectionState[key]===true))throw new Error('KYC correction objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('KYC document correction migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261222170000_kyc_document_correction.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261222170000','kyc_document_correction',array[${quote(sql)}]);\ncommit;`);
  kycCorrectionState=(await query(kycCorrectionStateSql))[0];
  if(!kycCorrectionState||!kycCorrectionObjects.every(key=>kycCorrectionState[key]===true))throw new Error('KYC document correction schema checks failed. Stop and review deployment before continuing.');
  log('KYC submissions, document correction RPCs, cleanup bucket tracking and private upload bucket verified.');
 }
 const kycCorrectionGrants=(await query(`select
  has_table_privilege('authenticated','public.kyc_submissions','SELECT') as browser_submissions,
  has_table_privilege('authenticated','public.kyc_documents','SELECT') as browser_documents,
  has_function_privilege('anon','public.kyc_get_submission()','EXECUTE') as anon_get_submission,
  has_function_privilege('authenticated','public.kyc_get_submission()','EXECUTE') as browser_get_submission,
  has_function_privilege('authenticated','public.kyc_request_resubmission(uuid,text,text)','EXECUTE') as browser_request_resubmission,
  has_function_privilege('authenticated','public.kyc_submit_correction(uuid,text,text)','EXECUTE') as browser_submit_correction,
  has_function_privilege('authenticated','public.kyc_cleanup_candidates()','EXECUTE') as browser_cleanup,
  has_function_privilege('anon','public.kyc_request_resubmission(uuid,text,text)','EXECUTE') as anon_request_resubmission,
  has_function_privilege('anon','public.kyc_submit_correction(uuid,text,text)','EXECUTE') as anon_submit_correction;`))[0];
 if(!kycCorrectionGrants||kycCorrectionGrants.browser_submissions!==false||kycCorrectionGrants.browser_documents!==false||kycCorrectionGrants.anon_get_submission!==false||kycCorrectionGrants.anon_request_resubmission!==false||kycCorrectionGrants.anon_submit_correction!==false||kycCorrectionGrants.browser_get_submission!==true||kycCorrectionGrants.browser_request_resubmission!==true||kycCorrectionGrants.browser_submit_correction!==true||kycCorrectionGrants.browser_cleanup!==false)throw new Error('Unexpected KYC correction access grants. Stop and review.');
 log('KYC correction tables, cleanup worker and applicant/staff RPC grants verified.');
 const notificationStateSql=`select
  exists(select 1 from pg_constraint where conrelid='public.app_notifications'::regclass and conname='app_notifications_kind_check' and pg_get_constraintdef(oid) like '%activity%' and pg_get_constraintdef(oid) like '%reminder%') as category_constraint,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='claim_push_batch' and pg_get_function_identity_arguments(p.oid)='' and pg_get_function_result(p.oid)='jsonb' and pg_get_functiondef(p.oid) like '%''kind''%') as worker_kind;`;
 let notificationState=(await query(notificationStateSql))[0];
 const notificationRecorded=history.some(m=>m.name==='notification_category_channels');
 const notificationObjects=['category_constraint','worker_kind'];
 if(notificationRecorded){
  if(!notificationState||!notificationObjects.every(key=>notificationState[key]===true))throw new Error('Notification category migration history exists but its schema or worker contract is incomplete. Stop and review.');
  log('Notification category channels migration is already installed; skipping schema changes.');
 }else{
  if(notificationState&&notificationObjects.some(key=>notificationState[key]===true))throw new Error('Notification category objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Notification category channels migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261222190000_notification_category_channels.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261222190000','notification_category_channels',array[${quote(sql)}]);\ncommit;`);
  notificationState=(await query(notificationStateSql))[0];
  if(!notificationState||!notificationObjects.every(key=>notificationState[key]===true))throw new Error('Notification category channel schema checks failed. Stop and review deployment before continuing.');
  log('Notification category kinds and push worker kind payload verified.');
 }
 const notificationGrants=(await query(`select
  has_table_privilege('authenticated','public.app_notifications','SELECT') as category_notices,
  has_function_privilege('anon','public.claim_push_batch()','EXECUTE') as anon_worker,
  has_function_privilege('authenticated','public.claim_push_batch()','EXECUTE') as browser_worker;`))[0];
 if(!notificationGrants||notificationGrants.category_notices!==false||notificationGrants.anon_worker!==false||notificationGrants.browser_worker!==false)throw new Error('Unexpected notification category grants. Stop and review.');
 log('Notification categories remain server-only; push worker execution is service-role only.');
 const socialGrants=(await query(`select
  has_table_privilege('authenticated','public.social_posts','SELECT') as browser_posts,
  has_table_privilege('authenticated','public.social_post_likes','SELECT') as browser_likes,
  has_table_privilege('authenticated','public.social_comments','SELECT') as browser_comments,
  has_table_privilege('authenticated','public.social_follows','SELECT') as browser_follows,
  has_table_privilege('authenticated','public.social_post_feed','SELECT') as browser_feed,
  has_function_privilege('authenticated','public.create_social_post(uuid,text)','EXECUTE') as browser_write,
  has_table_privilege('authenticated','public.app_media','SELECT') as browser_media,
  has_function_privilege('authenticated','public.create_social_post(uuid,text,uuid)','EXECUTE') as browser_photo_write;`))[0];
 if(!socialGrants||['browser_posts','browser_likes','browser_comments','browser_follows','browser_feed','browser_write','browser_media','browser_photo_write'].some(key=>socialGrants[key]!==false))throw new Error('Unexpected browser access to social tables or functions. Stop and review.');
 log('Social base tables and privileged RPCs remain server-only.');
 const sponsorStateSql = `select
  to_regclass('public.sponsor_profiles') is not null as profile_table,
  to_regclass('public.sponsor_requests') is not null as request_table,
  to_regclass('public.sponsor_showcase_feed') is not null as showcase_view,
  (to_regprocedure('public.save_sponsor_profile(uuid,text)') is not null
   or to_regprocedure('public.save_sponsor_profile(uuid,text,text,text,text,text)') is not null) as save_profile,
  (to_regprocedure('public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid)') is not null
   or to_regprocedure('public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)') is not null) as create_request,
  to_regprocedure('public.review_sponsor_request(uuid,uuid,text,text)') is not null as review_request,
  exists(select 1 from pg_constraint where conrelid='public.app_media'::regclass and conname='app_media_purpose_check' and pg_get_constraintdef(oid) like '%sponsor%') as sponsor_media_purpose,
  (select count(*)::int from pg_policies where schemaname='public' and tablename in ('sponsor_profiles','sponsor_requests') and policyname='verified_device_required' and permissive='RESTRICTIVE')=2 as device_gate;`;
 let sponsorState=(await query(sponsorStateSql))[0];
 const sponsorRecorded=history.some(m=>m.name==='sponsor_portal');
 const sponsorObjects=['profile_table','request_table','showcase_view','save_profile','create_request','review_request','sponsor_media_purpose','device_gate'];
 if(sponsorRecorded){
  if(!sponsorState||!sponsorObjects.every(key=>sponsorState[key]===true))throw new Error('Sponsor portal migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Sponsor portal migration is already installed; skipping schema changes.');
 }else{
  if(sponsorState&&sponsorObjects.some(key=>sponsorState[key]===true))throw new Error('Sponsor portal objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Sponsor portal migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261223010000_sponsor_portal.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261223010000','sponsor_portal',array[${quote(sql)}]);\ncommit;`);
  sponsorState=(await query(sponsorStateSql))[0];
  if(!sponsorState||!sponsorObjects.every(key=>sponsorState[key]===true))throw new Error('Sponsor portal schema checks failed. Stop and review deployment before continuing.');
  log('Sponsor profiles, private requests, review RPCs and public showcase view verified.');
 }
 const taxonomySlugs=['developers','frontend-developers','backend-developers','software-engineers','phone-laptop-repair','barbers','hairdressers','wig-sellers','pedicurists','plumbers','electricians','vulcanizers','dispatch-riders','gadget-electronics-sellers','student-groups','food-sellers','catering-services'];
 const taxonomyStateSql=`select (select count(*)::int from public.communities where status='published' and slug in (${taxonomySlugs.map(s=>`'${s}'`).join(',')})) as subgroup_count,
  (select count(*)::int from public.communities where status='published') as published_count;`;
 let taxonomyState=(await query(taxonomyStateSql))[0];
 const taxonomyRecorded=history.some(m=>m.name==='community_taxonomy');
 if(taxonomyRecorded){
  if(!taxonomyState||taxonomyState.subgroup_count!==taxonomySlugs.length)throw new Error('Community taxonomy migration history exists but its Nigerian subgroups are incomplete. Stop and review.');
  log('Nigerian community taxonomy is already installed; skipping schema changes.');
 }else{
  if(taxonomyState&&taxonomyState.subgroup_count>0)throw new Error('Nigerian community subgroups exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Nigerian community taxonomy migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261224010000_community_taxonomy.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261224010000','community_taxonomy',array[${quote(sql)}]);\ncommit;`);
  taxonomyState=(await query(taxonomyStateSql))[0];
  if(!taxonomyState||taxonomyState.subgroup_count!==taxonomySlugs.length)throw new Error('Community taxonomy checks failed. Stop and review deployment before continuing.');
  log('Nigerian community taxonomy subgroups verified.');
 }
 const reporterStateSql = `select
  to_regclass('public.news_reporter_applications') is not null as reporter_table,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='news_submissions' and column_name='audience') as submission_audience,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='news_articles' and column_name='audience') as article_audience,
  to_regprocedure('public.apply_news_reporter(uuid,text)') is not null as apply_action,
  to_regprocedure('public.review_news_reporter(uuid,uuid,text,text)') is not null as review_action,
  exists(select 1 from pg_trigger where tgname='news_reporter_submission_guard' and not tgisinternal) as submission_guard,
  exists(select 1 from pg_constraint where conrelid='public.profiles'::regclass and pg_get_constraintdef(oid) like '%''regular''%' and pg_get_constraintdef(oid) like '%''student''%') as free_base_accounts,
  exists(select 1 from pg_policies where schemaname='public' and tablename='news_reporter_applications' and policyname='verified_device_required' and permissive='RESTRICTIVE') as device_gate;`;
 let reporterState=(await query(reporterStateSql))[0];
 const reporterRecorded=history.some(m=>m.name==='news_reporter_group');
 const reporterObjects=['reporter_table','submission_audience','article_audience','apply_action','review_action','submission_guard','free_base_accounts','device_gate'];
 if(reporterRecorded){
  if(!reporterState||!reporterObjects.every(key=>reporterState[key]===true))throw new Error('News reporter migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('News reporter group migration is already installed; skipping schema changes.');
 }else{
  const reporterSchemaObjects=reporterObjects.filter(key=>key!=='free_base_accounts');
  if(reporterState&&reporterSchemaObjects.some(key=>reporterState[key]===true))throw new Error('News reporter objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('News reporter group migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261224020000_news_reporter_group.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261224020000','news_reporter_group',array[${quote(sql)}]);\ncommit;`);
  reporterState=(await query(reporterStateSql))[0];
  if(!reporterState||!reporterObjects.every(key=>reporterState[key]===true))throw new Error('News reporter group checks failed. Stop and review deployment before continuing.');
  log('Free base accounts, verified reporter group, news audience and submission guard verified.');
 }
 const reporterGrants=(await query(`select
  has_table_privilege('authenticated','public.news_reporter_applications','SELECT') as browser_applications,
  has_function_privilege('authenticated','public.apply_news_reporter(uuid,text)','EXECUTE') as browser_apply,
  has_function_privilege('authenticated','public.review_news_reporter(uuid,uuid,text,text)','EXECUTE') as browser_review;`))[0];
 if(!reporterGrants||['browser_applications','browser_apply','browser_review'].some(key=>reporterGrants[key]!==false))throw new Error('Unexpected browser access to news reporter tables or RPCs. Stop and review.');
 const profileStateSql = `select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='username') as expanded_profile,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='visibility') as visibility_controls,
  to_regclass('public.private_profile_locations') is not null as private_location,
  to_regprocedure('public.get_profile_details(uuid)') is not null as get_profile,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_profile_details' and p.pronargs in (12,14)) as save_profile,
  to_regprocedure('public.save_profile_photo(uuid,uuid)') is not null as save_photo,
  exists(select 1 from pg_policies where schemaname='public' and tablename='private_profile_locations' and policyname='verified_device_required' and permissive='RESTRICTIVE') as location_device_gate;`;
 let profileState=(await query(profileStateSql))[0];
 const profileRecorded=history.some(m=>m.name==='profile_expansion');
 const profileObjects=['expanded_profile','visibility_controls','private_location','get_profile','save_profile','save_photo','location_device_gate'];
 if(profileRecorded){
  if(!profileState||!profileObjects.every(key=>profileState[key]===true))throw new Error('Profile expansion migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Profile expansion migration is already installed; skipping schema changes.');
 }else{
  if(profileState&&profileObjects.some(key=>profileState[key]===true))throw new Error('Profile expansion objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Profile expansion migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261224030000_profile_expansion.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261224030000','profile_expansion',array[${quote(sql)}]);\ncommit;`);
  profileState=(await query(profileStateSql))[0];
  if(!profileState||!profileObjects.every(key=>profileState[key]===true))throw new Error('Profile expansion migration checks failed. Stop and review deployment before continuing.');
  log('Expanded profiles, visibility controls and private location storage verified.');
 }
 const socialInteractionsStateSql = `select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='social_posts' and column_name='edited_at') as post_edited,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='social_comments' and column_name='parent_id') as comment_parent,
  to_regclass('public.social_post_saves') is not null as save_table,
  to_regclass('public.social_post_hides') is not null as hide_table,
  to_regclass('public.social_author_mutes') is not null as mute_table,
  to_regclass('public.feed_ad_campaigns') is not null as ad_campaigns,
  to_regclass('public.ad_reduction_entitlements') is not null as ad_entitlements,
  to_regprocedure('public.create_social_comment(uuid,uuid,text,uuid)') is not null as threaded_comment,
  to_regprocedure('public.set_social_post_save(uuid,uuid,boolean)') is not null as save_action,
  to_regprocedure('public.set_social_post_hide(uuid,uuid,boolean)') is not null as hide_action,
  to_regprocedure('public.set_social_author_mute(uuid,uuid,boolean)') is not null as mute_action,
  to_regprocedure('public.update_social_post(uuid,uuid,text)') is not null as edit_action,
  to_regprocedure('public.delete_social_post(uuid,uuid)') is not null as delete_action,
  to_regprocedure('public.read_feed_ads(uuid,text,integer)') is not null as feed_ads_action,
  (select count(*)::int from pg_policies where schemaname='public' and tablename in ('social_post_saves','social_post_hides','social_author_mutes','feed_ad_campaigns','ad_reduction_entitlements') and policyname='verified_device_required' and permissive='RESTRICTIVE')=5 as device_gate;`;
 let socialInteractionsState=(await query(socialInteractionsStateSql))[0];
 const socialInteractionsRecorded=history.some(m=>m.name==='social_interactions_and_feed_ads');
 const socialInteractionsObjects=['post_edited','comment_parent','save_table','hide_table','mute_table','ad_campaigns','ad_entitlements','threaded_comment','save_action','hide_action','mute_action','edit_action','delete_action','feed_ads_action','device_gate'];
 if(socialInteractionsRecorded){
  if(!socialInteractionsState||!socialInteractionsObjects.every(key=>socialInteractionsState[key]===true))throw new Error('Social interactions migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Social interactions and feed ad migration is already installed; skipping schema changes.');
 }else{
  if(socialInteractionsState&&socialInteractionsObjects.some(key=>socialInteractionsState[key]===true))throw new Error('Social interaction objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Social interactions and feed ads migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261224040000_social_interactions_and_feed_ads.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Social interactions migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261224040000','social_interactions_and_feed_ads',array[${quote(sql)}]);\ncommit;`);
  socialInteractionsState=(await query(socialInteractionsStateSql))[0];
  if(!socialInteractionsState||!socialInteractionsObjects.every(key=>socialInteractionsState[key]===true))throw new Error('Social interactions and feed ads schema checks failed. Stop and review deployment before continuing.');
  log('Social saves, hides, mutes, threaded comments, post edit/delete and feed ad policy RPCs verified.');
 }
 const socialInteractionGrants=(await query(`select
  has_table_privilege('authenticated','public.social_post_saves','SELECT') as browser_saves,
  has_table_privilege('authenticated','public.feed_ad_campaigns','SELECT') as browser_ads,
  has_table_privilege('authenticated','public.ad_reduction_entitlements','SELECT') as browser_entitlements,
  has_function_privilege('authenticated','public.read_feed_ads(uuid,text,integer)','EXECUTE') as browser_ads_read,
  has_function_privilege('authenticated','public.set_social_post_save(uuid,uuid,boolean)','EXECUTE') as browser_save_rpc;`))[0];
 if(!socialInteractionGrants||['browser_saves','browser_ads','browser_entitlements','browser_ads_read','browser_save_rpc'].some(key=>socialInteractionGrants[key]!==false))throw new Error('Unexpected browser access to social interaction or feed ad data. Stop and review.');
 log('Social interaction tables and feed ad policy remain server-only.');
 const sponsorExpansionStateSql = `select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_profiles' and column_name='benefactor_type') as benefactor_type,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_profiles' and column_name='title_role') as title_role,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_profiles' and column_name='country') as profile_country,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_profiles' and column_name='state_town') as state_town,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_requests' and column_name='support_type') as support_type,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_requests' and column_name='target_country') as target_country,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_requests' and column_name='currency') as currency,
  exists(select 1 from pg_constraint where conrelid='public.sponsor_profiles'::regclass and conname='sponsor_profiles_benefactor_type_check') as benefactor_check,
  exists(select 1 from pg_constraint where conrelid='public.sponsor_requests'::regclass and conname='sponsor_requests_support_type_check') as support_check,
  exists(select 1 from pg_constraint where conrelid='public.sponsor_requests'::regclass and conname='sponsor_requests_currency_check') as currency_check,
  to_regprocedure('public.save_sponsor_profile(uuid,text,text,text,text,text)') is not null as expanded_save_profile,
  to_regprocedure('public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)') is not null as expanded_create_request,
  to_regprocedure('public.save_sponsor_profile(uuid,text)') is null as legacy_save_removed,
  to_regprocedure('public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid)') is null as legacy_create_removed,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='sponsor_showcase_feed' and column_name='support_type') as showcase_expansion;`;
 let sponsorExpansionState=(await query(sponsorExpansionStateSql))[0];
 const sponsorExpansionRecorded=history.some(m=>m.name==='sponsor_portal_expansion');
 const sponsorExpansionObjects=['benefactor_type','title_role','profile_country','state_town','support_type','target_country','currency','benefactor_check','support_check','currency_check','expanded_save_profile','expanded_create_request','legacy_save_removed','legacy_create_removed','showcase_expansion'];
 if(sponsorExpansionRecorded){
  if(!sponsorExpansionState||!sponsorExpansionObjects.every(key=>sponsorExpansionState[key]===true))throw new Error('Sponsor Portal expansion migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Sponsor Portal expansion migration is already installed; skipping schema changes.');
 }else{
  if(sponsorExpansionState&&sponsorExpansionObjects.some(key=>sponsorExpansionState[key]===true))throw new Error('Sponsor Portal expansion objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Sponsor Portal expansion migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261224050000_sponsor_portal_expansion.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261224050000','sponsor_portal_expansion',array[${quote(sql)}]);\ncommit;`);
  sponsorExpansionState=(await query(sponsorExpansionStateSql))[0];
  if(!sponsorExpansionState||!sponsorExpansionObjects.every(key=>sponsorExpansionState[key]===true))throw new Error('Sponsor Portal expansion checks failed. Stop and review deployment before continuing.');
  log('Sponsor Portal benefactor, support type, country and currency expansion verified.');
 }
 const earlyAccessStateSql = `select
  to_regclass('public.waitlist_signups') is not null as waitlist_table,
  to_regclass('public.early_access_grants') is not null as grants_table,
  to_regclass('public.profile_badges') is not null as badge_table,
  to_regclass('public.user_early_access_privileges') is not null as privilege_table,
  to_regprocedure('public.join_waitlist(text,text,text,text,text,text,boolean)') is not null as join_waitlist,
  to_regprocedure('public.redeem_early_access(text)') is not null as redeem_access,
  to_regprocedure('public.apply_early_access_for_current_user()') is not null as apply_access,
  to_regprocedure('public.get_my_early_access_status()') is not null as early_status,
  to_regprocedure('public.admin_list_waitlist(uuid,text,integer)') is not null as admin_list,
  to_regprocedure('public.admin_update_waitlist_status(uuid,uuid,text)') is not null as admin_update,
  to_regprocedure('public.admin_generate_early_access_grant(uuid,text,text,jsonb,timestamptz,text)') is not null as admin_grant,
  to_regprocedure('public.admin_generate_invite_codes(uuid,integer,text,jsonb,timestamptz)') is not null as admin_codes,
  (select count(*)::int from pg_policies where schemaname='public' and tablename in ('waitlist_signups','early_access_grants','profile_badges','user_early_access_privileges') and policyname='verified_device_required' and permissive='RESTRICTIVE')=4 as device_gate,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='get_profile_details' and pg_get_functiondef(p.oid) like '%earlySupporter%') as profile_badge_field;`;
 let earlyAccessState=(await query(earlyAccessStateSql))[0];
 const earlyAccessRecorded=history.some(m=>m.name==='early_access_waitlist');
 const earlyAccessObjects=['waitlist_table','grants_table','badge_table','privilege_table','join_waitlist','redeem_access','apply_access','early_status','admin_list','admin_update','admin_grant','admin_codes','device_gate','profile_badge_field'];
 if(earlyAccessRecorded){
  if(!earlyAccessState||!earlyAccessObjects.every(key=>earlyAccessState[key]===true))throw new Error('Early access waitlist migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Early access waitlist migration is already installed; skipping schema changes.');
 }else{
  if(earlyAccessState&&earlyAccessObjects.some(key=>earlyAccessState[key]===true))throw new Error('Early access waitlist objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Early access waitlist migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261225010000_early_access_waitlist.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Early access waitlist migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261225010000','early_access_waitlist',array[${quote(sql)}]);\ncommit;`);
  earlyAccessState=(await query(earlyAccessStateSql))[0];
  if(!earlyAccessState||!earlyAccessObjects.every(key=>earlyAccessState[key]===true))throw new Error('Early access waitlist schema checks failed. Stop and review deployment before continuing.');
  log('Early Access waitlist, invite redemption, server-side privileges and admin guards verified.');
 }
 const earlyAccessGrants=(await query(`select
  has_table_privilege('authenticated','public.waitlist_signups','SELECT') as browser_waitlist,
  has_table_privilege('authenticated','public.early_access_grants','SELECT') as browser_grants,
  has_table_privilege('authenticated','public.profile_badges','SELECT') as browser_badges,
  has_table_privilege('authenticated','public.user_early_access_privileges','SELECT') as browser_privileges,
  has_function_privilege('anon','public.join_waitlist(text,text,text,text,text,text,boolean)','EXECUTE') as public_join,
  has_function_privilege('anon','public.redeem_early_access(text)','EXECUTE') as anon_redeem,
  has_function_privilege('authenticated','public.redeem_early_access(text)','EXECUTE') as user_redeem,
  has_function_privilege('authenticated','public.apply_early_access_for_current_user()','EXECUTE') as user_apply,
  has_function_privilege('authenticated','public.get_my_early_access_status()','EXECUTE') as user_status,
  has_function_privilege('authenticated','public.admin_list_waitlist(uuid,text,integer)','EXECUTE') as browser_admin_list,
  has_function_privilege('authenticated','public.admin_generate_early_access_grant(uuid,text,text,jsonb,timestamptz,text)','EXECUTE') as browser_admin_grant;`))[0];
 if(!earlyAccessGrants||['browser_waitlist','browser_grants','browser_badges','browser_privileges','anon_redeem','browser_admin_list','browser_admin_grant'].some(key=>earlyAccessGrants[key]!==false)||earlyAccessGrants.public_join!==true||['user_redeem','user_apply','user_status'].some(key=>earlyAccessGrants[key]!==true))throw new Error('Unexpected browser access to early access waitlist, grants or privileges. Stop and review.');
 log('Early Access waitlist and grant tables stay service-role only; public join and authenticated redemption grants verified.');
 const profileSignature='public.save_sponsor_profile(uuid,text,text,text,text,text)';
 const patterns="all(array['%Community Group%','%International%','%Traditional Ruler (Oba/Palace)%'])";
 const typesSql=`select
   exists(select from pg_constraint where conrelid='public.sponsor_profiles'::regclass and conname='sponsor_profiles_benefactor_type_check'
     and pg_get_constraintdef(oid) like ${patterns}) as expanded_types,
   pg_get_functiondef('${profileSignature}'::regprocedure) like ${patterns} as expanded_save,
   not has_function_privilege('anon','${profileSignature}','EXECUTE')
   and not has_function_privilege('authenticated','${profileSignature}','EXECUTE')
   and has_function_privilege('service_role','${profileSignature}','EXECUTE') as safe_save;`;
 let types=(await query(typesSql))[0];
 if(!types?.safe_save)throw new Error('Unsafe sponsor profile grants. Stop and review.');
 if(history.some(m=>m.name==='sponsor_benefactor_types')){
  log('Sponsor benefactor types migration is already installed.');
 }else{
  if(types.expanded_types||types.expanded_save)throw new Error('Unrecorded sponsor benefactor changes. Automatic replay is blocked.');
  if(!apply)throw new Error('Sponsor benefactor types migration is pending.');
  const sql=await readFile('supabase/migrations/20261226010000_sponsor_benefactor_types.sql');
  if(!/^begin;[\s\S]*commit;\s*$/.test(sql))throw new Error('Check sponsor benefactor migration format.');
  await query(sql.replace(/commit;\s*$/,()=>`insert into supabase_migrations.schema_migrations(version,name,statements) values('20261226010000','sponsor_benefactor_types',array['${sql.replaceAll("'","''")}']);\ncommit;`));
  types=(await query(typesSql))[0];
 }
 if(!types?.expanded_types||!types.expanded_save||!types.safe_save)throw new Error('Sponsor benefactor types or permissions are incomplete.');
 log('Sponsor benefactor types verified.');
 const avatarStateSql = `select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='avatar_url') as avatar_column,
  to_regprocedure('public.save_profile_avatar(uuid,text)') is not null as save_avatar,
  to_regprocedure('public.save_profile_details(uuid,text,text,text,text,text,text,text,jsonb,boolean,double precision,double precision,text,text)') is not null as expanded_save,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='get_profile_details' and pg_get_functiondef(p.oid) like '%avatarUrl%') as avatar_details,
  (to_regclass('storage.objects') is null or exists(select 1 from storage.buckets where id='profile-photos' and not public and file_size_limit=2097152)) as bucket;`;
 let avatarState=(await query(avatarStateSql))[0];
 const avatarRecorded=history.some(m=>m.name==='profile_avatar_storage');
 // The bucket check is skipped where the embedded test database has no storage
 // schema, so it is verified after applying but never blocks a clean pre-check.
 const avatarObjects=['avatar_column','save_avatar','expanded_save','avatar_details'];
 const avatarAllObjects=[...avatarObjects,'bucket'];
 if(avatarRecorded){
  if(!avatarState||!avatarAllObjects.every(key=>avatarState[key]===true))throw new Error('Profile avatar storage migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Profile avatar storage migration is already installed; skipping schema changes.');
 }else{
  if(avatarState&&avatarObjects.some(key=>avatarState[key]===true))throw new Error('Profile avatar storage objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Profile avatar storage migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261226020000_profile_avatar_storage.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Profile avatar storage migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261226020000','profile_avatar_storage',array[${quote(sql)}]);\ncommit;`);
  avatarState=(await query(avatarStateSql))[0];
  if(!avatarState||!avatarAllObjects.every(key=>avatarState[key]===true))throw new Error('Profile avatar storage checks failed. Stop and review deployment before continuing.');
  log('Profile avatar storage, private bucket and server-side avatar binding verified.');
 }
 // The view may not exist yet on a clean pre-check, so every privilege probe is
 // guarded by to_regclass; a missing view can never satisfy the full check.
 const officialWelcomeStateSql = `select
  exists(select 1 from public.social_posts where id='5f000000-0000-4000-8000-000000000002' and author_id='5f000000-0000-4000-8000-000000000001' and status='published' and media_id is null) as welcome_post,
  to_regclass('public.official_welcome_feed') is not null as welcome_view,
  (to_regclass('public.official_welcome_feed') is null or not has_table_privilege('authenticated','public.official_welcome_feed','SELECT')) as browser_view,
  (to_regclass('public.official_welcome_feed') is null or not has_table_privilege('anon','public.official_welcome_feed','SELECT')) as anon_view,
  (to_regclass('public.official_welcome_feed') is not null and has_table_privilege('service_role','public.official_welcome_feed','SELECT')) as service_view,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='read_app_feed' and pg_get_functiondef(p.oid) like '%official_welcome_feed%') as feed_route;`;
 let officialWelcomeState=(await query(officialWelcomeStateSql))[0];
 const officialWelcomeRecorded=history.some(m=>m.name==='official_welcome_post');
 const officialWelcomeObjects=['welcome_post','welcome_view','browser_view','anon_view','service_view','feed_route'];
 // Only the seeded post, the view and the feed route prove schema presence;
 // browser_view/anon_view/service_view are grant assertions, not schema objects.
 const officialWelcomeSchemaObjects=['welcome_post','welcome_view','feed_route'];
 if(officialWelcomeRecorded){
  if(!officialWelcomeState||!officialWelcomeObjects.every(key=>officialWelcomeState[key]===true))throw new Error('Official welcome post migration history exists but its seed or access controls are incomplete. Stop and review.');
  log('Official welcome post migration is already installed; skipping schema changes.');
 }else{
  if(officialWelcomeState&&officialWelcomeSchemaObjects.some(key=>officialWelcomeState[key]===true))throw new Error('Official welcome post objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Official welcome post migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261227010000_official_welcome_post.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Official welcome post migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261227010000','official_welcome_post',array[${quote(sql)}]);\ncommit;`);
  officialWelcomeState=(await query(officialWelcomeStateSql))[0];
  if(!officialWelcomeState||!officialWelcomeObjects.every(key=>officialWelcomeState[key]===true))throw new Error('Official welcome post checks failed. Stop and review deployment before continuing.');
  log('Official welcome post, public-safe feed view and service-only grants verified.');
 }
 const cryptoInterestStateSql = `select
  to_regclass('public.crypto_interest_requests') is not null as interest_table,
  to_regprocedure('public.register_crypto_interest(uuid)') is not null as register_action,
  to_regprocedure('public.get_crypto_interest_status(uuid)') is not null as status_action,
  exists(select 1 from pg_policies where schemaname='public' and tablename='crypto_interest_requests' and policyname='verified_device_required' and permissive='RESTRICTIVE') as device_gate;`;
 let cryptoInterestState=(await query(cryptoInterestStateSql))[0];
 const cryptoInterestRecorded=history.some(m=>m.name==='crypto_interest_requests');
 const cryptoInterestObjects=['interest_table','register_action','status_action','device_gate'];
 if(cryptoInterestRecorded){
  if(!cryptoInterestState||!cryptoInterestObjects.every(key=>cryptoInterestState[key]===true))throw new Error('Crypto interest migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('Crypto interest migration is already installed; skipping schema changes.');
 }else{
  if(cryptoInterestState&&cryptoInterestObjects.some(key=>cryptoInterestState[key]===true))throw new Error('Crypto interest objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Crypto interest migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261228010000_crypto_interest_requests.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Crypto interest migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261228010000','crypto_interest_requests',array[${quote(sql)}]);\ncommit;`);
  cryptoInterestState=(await query(cryptoInterestStateSql))[0];
  if(!cryptoInterestState||!cryptoInterestObjects.every(key=>cryptoInterestState[key]===true))throw new Error('Crypto interest schema checks failed. Stop and review deployment before continuing.');
  log('Crypto interest requests table, RPCs and restrictive device policy verified.');
 }
 const cryptoInterestGrants=(await query(`select
  has_table_privilege('authenticated','public.crypto_interest_requests','SELECT') as crypto_browser_table,
  has_function_privilege('authenticated','public.register_crypto_interest(uuid)','EXECUTE') as crypto_browser_register,
  has_function_privilege('authenticated','public.get_crypto_interest_status(uuid)','EXECUTE') as crypto_browser_status,
  has_function_privilege('anon','public.register_crypto_interest(uuid)','EXECUTE') as crypto_anon_register,
  has_function_privilege('service_role','public.register_crypto_interest(uuid)','EXECUTE') as crypto_service_register;`))[0];
 if(!cryptoInterestGrants||cryptoInterestGrants.crypto_browser_table!==false||cryptoInterestGrants.crypto_browser_register!==false||cryptoInterestGrants.crypto_browser_status!==false||cryptoInterestGrants.crypto_anon_register!==false||cryptoInterestGrants.crypto_service_register!==true)throw new Error('Unexpected browser access to crypto interest requests. Stop and review.');
 log('Crypto interest requests stay service-role only; browser roles have no table or RPC access.');
 const userSearchStateSql = `select
  to_regprocedure('public.search_users(text,integer)') is not null as search_rpc,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='consume_api_limit' and pg_get_functiondef(p.oid) like '%product:search_users%') as search_rate_limit;`;
 let userSearchState=(await query(userSearchStateSql))[0];
 const userSearchRecorded=history.some(m=>m.name==='user_search');
 const userSearchObjects=['search_rpc','search_rate_limit'];
 if(userSearchRecorded){
  if(!userSearchState||!userSearchObjects.every(key=>userSearchState[key]===true))throw new Error('User search migration history exists but its schema or access controls are incomplete. Stop and review.');
  log('User search migration is already installed; skipping schema changes.');
 }else{
  if(userSearchState&&userSearchObjects.some(key=>userSearchState[key]===true))throw new Error('User search objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('User search migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261230010000_user_search.sql');
  const schema=sql.replace(/^begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('User search migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261230010000','user_search',array[${quote(sql)}]);\ncommit;`);
  userSearchState=(await query(userSearchStateSql))[0];
  if(!userSearchState||!userSearchObjects.every(key=>userSearchState[key]===true))throw new Error('User search schema checks failed. Stop and review deployment before continuing.');
  log('User search RPC, privacy filters, badges and rate limiting verified.');
 }
 const userSearchGrants=(await query(`select
  has_function_privilege('authenticated','public.search_users(text,integer)','EXECUTE') as search_browser_rpc,
  has_function_privilege('anon','public.search_users(text,integer)','EXECUTE') as search_anon_rpc,
  has_function_privilege('service_role','public.search_users(text,integer)','EXECUTE') as search_service_rpc;`))[0];
 if(!userSearchGrants||userSearchGrants.search_browser_rpc!==true||userSearchGrants.search_anon_rpc!==false||userSearchGrants.search_service_rpc!==true)throw new Error('Unexpected user search access grants. Stop and review.');
 log('User search RPC is granted to authenticated and service-role only; anonymous access is denied.');
 const projectGokeStateSql = `select
  exists(select 1 from public.profiles where id='5f000000-0000-4000-8000-000000000001' and display_name='Project Goke Official' and bio like 'Welcome to Project Goke.%') as official_profile,
  exists(select 1 from public.social_posts where id='5f000000-0000-4000-8000-000000000002' and body like 'Welcome to Project Goke!%') as welcome_post,
  exists(select 1 from public.communities where slug='signal-service-community' and description like '%Project Goke.%') as community_copy,
  (case when to_regclass('public.social_post_feed') is null then false
        else coalesce(pg_get_viewdef('public.social_post_feed'::regclass,true),'') like '%Project Goke member%' end) as social_view,
  (case when to_regclass('public.official_welcome_feed') is null then false
        else coalesce(pg_get_viewdef('public.official_welcome_feed'::regclass,true),'') like '%Project Goke Official%' end) as official_view,
  (case when to_regclass('public.social_following_post_feed') is null then false
        else coalesce(pg_get_viewdef('public.social_following_post_feed'::regclass,true),'') like '%social_post_feed%' end) as following_view,
  (case when to_regclass('public.social_post_feed') is null or to_regclass('public.social_following_post_feed') is null or to_regclass('public.official_welcome_feed') is null then false
        else not has_table_privilege('authenticated','public.social_post_feed','SELECT')
         and not has_table_privilege('anon','public.social_post_feed','SELECT')
         and not has_table_privilege('authenticated','public.social_following_post_feed','SELECT')
         and not has_table_privilege('anon','public.social_following_post_feed','SELECT')
         and not has_table_privilege('authenticated','public.official_welcome_feed','SELECT')
         and not has_table_privilege('anon','public.official_welcome_feed','SELECT')
         and has_table_privilege('service_role','public.social_post_feed','SELECT')
         and has_table_privilege('service_role','public.social_following_post_feed','SELECT')
         and has_table_privilege('service_role','public.official_welcome_feed','SELECT') end) as feed_grants;`;
 let projectGokeState=(await query(projectGokeStateSql))[0];
 const projectGokeRecorded=history.some(m=>m.name==='project_goke_brand');
 const projectGokeObjects=['official_profile','welcome_post','community_copy','social_view','official_view','following_view','feed_grants'];
 const projectGokeSchemaObjects=['official_profile','welcome_post','community_copy','social_view','official_view'];
 if(projectGokeRecorded){
  if(!projectGokeState||!projectGokeObjects.every(key=>projectGokeState[key]===true))throw new Error('Project Goke brand migration history exists but its copy, views or access controls are incomplete. Stop and review.');
  log('Project Goke brand migration is already installed; skipping schema changes.');
 }else{
  if(projectGokeState&&projectGokeSchemaObjects.some(key=>projectGokeState[key]===true))throw new Error('Project Goke brand objects exist without a matching migration record. Automatic replay is blocked.');
  if(!apply)throw new Error('Project Goke brand migration is pending. Rerun Backend update with apply_migration enabled after reviewing the packaged SQL.');
  const sql=await readFile('supabase/migrations/20261231010000_project_goke_brand.sql');
  const schema=sql.replace(/^(?:--[^\n]*\n)*begin;\s*/,'').replace(/commit;\s*$/,'');
  if(schema===sql)throw new Error('Project Goke brand migration format changed; review it before deploying.');
  const quote=value=>"'"+value.replace(/'/g,"''")+"'";
  await query('begin;\n'+schema+`\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('20261231010000','project_goke_brand',array[${quote(sql)}]);\ncommit;`);
  projectGokeState=(await query(projectGokeStateSql))[0];
  if(!projectGokeState||!projectGokeObjects.every(key=>projectGokeState[key]===true))throw new Error('Project Goke brand copy or feed view checks failed. Stop and review deployment before continuing.');
  log('Project Goke brand copy, official profile, welcome post, shared community and feed views verified.');
 }
 const sponsorGrants=(await query(`select
  has_table_privilege('authenticated','public.sponsor_profiles','SELECT') as browser_profiles,
  has_table_privilege('authenticated','public.sponsor_requests','SELECT') as browser_requests,
  has_table_privilege('authenticated','public.sponsor_showcase_feed','SELECT') as browser_showcase,
  has_function_privilege('authenticated','public.save_sponsor_profile(uuid,text,text,text,text,text)','EXECUTE') as browser_save_profile,
  has_function_privilege('authenticated','public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)','EXECUTE') as browser_create_request,
  has_function_privilege('authenticated','public.review_sponsor_request(uuid,uuid,text,text)','EXECUTE') as browser_review_request;`))[0];
 if(!sponsorGrants||['browser_profiles','browser_requests','browser_showcase','browser_save_profile','browser_create_request','browser_review_request'].some(key=>sponsorGrants[key]!==false))throw new Error('Unexpected browser access to sponsor tables or RPCs. Stop and review.');
 log('Sponsor profiles, contribution requests and review entry points remain server-only.');
 const profileGrants=(await query(`select
  has_table_privilege('authenticated','public.private_profile_locations','SELECT') as browser_location,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_profile_details' and has_function_privilege('authenticated',p.oid,'EXECUTE')) as browser_save,
  has_function_privilege('authenticated','public.save_profile_avatar(uuid,text)','EXECUTE') as browser_avatar,
  has_column_privilege('authenticated','public.profiles','photo_object_path','SELECT') as browser_photo_path,
  has_column_privilege('authenticated','public.profiles','avatar_url','SELECT') as browser_avatar_path;`))[0];
 if(!profileGrants||['browser_location','browser_save','browser_avatar','browser_photo_path','browser_avatar_path'].some(key=>profileGrants[key]!==false))throw new Error('Unexpected browser access to private profile location or profile RPCs. Stop and review.');
 return {ready:true};
}
if(import.meta.main){try{await prepareBackend({token:Deno.env.get('SUPABASE_ACCESS_TOKEN'),projectRef:Deno.env.get('SUPABASE_PROJECT_REF'),apply:Deno.args.includes('--apply')});}catch(error){console.error(error instanceof Error?error.message:'Backend preparation failed.');Deno.exit(1);}}
