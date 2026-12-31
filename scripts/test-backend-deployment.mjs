import assert from 'node:assert/strict';
import {prepareBackend} from './deploy-backend.mjs';
import {readFile} from 'node:fs/promises';
const baseline=['20261018221340','20261018221342','20261018221344','20261018221356','20261018222215','20261018223425','20261018233355','20261018233417'].map(version=>({version,name:'foundation'}));
let installed=false,recorded=false,writes=0,granted=false,
 deviceInstalled=false,deviceRecorded=false,
 communityInstalled=false,categoryInstalled=false,
 socialInstalled=false,socialRecorded=false,
 socialPhotoInstalled=false,socialPhotoRecorded=false,
 socialInteractionsInstalled=false,socialInteractionsRecorded=false,socialInteractionsPartial=false,badSocialInteractionGrants=false,
 studentDirectoryInstalled=false,studentDirectoryRecorded=false,
 studentAcademicInstalled=false,studentAcademicRecorded=false,badStudentGrants=false,
 timestampedSocialHistory=false,timestampedStudentHistory=false,
 kycCorrectionInstalled=false,kycCorrectionRecorded=false,kycCorrectionPartial=false,badKycGrants=false,
 notificationInstalled=false,notificationRecorded=false,notificationPartial=false,badNotificationGrants=false,
 sponsorInstalled=false,sponsorRecorded=false,badSponsorGrants=false,badSponsorRpcGrant=false,
 sponsorExpansionInstalled=false,sponsorExpansionRecorded=false,sponsorExpansionPartial=false,
 taxonomyInstalled=false,taxonomyRecorded=false,
 reporterInstalled=false,reporterRecorded=false,
 profileInstalled=false,profileRecorded=false,badProfileGrants=false,
 typesInstalled=false,typesRecorded=false,typesPartial=false,badTypes=false,
 earlyAccessInstalled=false,earlyAccessRecorded=false,earlyAccessPartial=false,badEarlyAccessGrants=false,
 avatarInstalled=false,avatarRecorded=false,avatarPartial=false,
 officialWelcomeInstalled=false,officialWelcomeRecorded=false,officialWelcomePartial=false,
 cryptoInterestInstalled=false,cryptoInterestRecorded=false,cryptoInterestPartial=false,badCryptoInterestGrants=false,
 userSearchInstalled=false,userSearchRecorded=false,userSearchPartial=false,badUserSearchGrants=false,
 projectGokeInstalled=false,projectGokeRecorded=false,projectGokePartial=false;
const appliedVersions=[];
const queryFn=async sql=>{
 if(sql.startsWith('select version'))return [
  ...baseline,
  ...(recorded?[{version:'20261019032619',name:'messaging_notifications_media'}]:[]),
  ...(deviceRecorded?[{version:'20261019090623',name:'device_email_verification'}]:[]),
  ...(communityInstalled?[{version:'20261104040507',name:'professional_communities'}]:[]),
  ...(categoryInstalled?[{version:'20261104040517',name:'community_category_revoke'}]:[]),
  ...(socialRecorded?[{version:timestampedSocialHistory?'20261219121727':'20261219090000',name:'social_experience_foundation'}]:[]),
  ...(socialPhotoRecorded?[{version:timestampedSocialHistory?'20261219121746':'20261219120000',name:'social_post_photos'}]:[]),
  ...(studentDirectoryRecorded?[{version:timestampedStudentHistory?'20261221094512':'20261221010000',name:'student_registration_directory'}]:[]),
  ...(studentAcademicRecorded?[{version:timestampedStudentHistory?'20261222121540':'20261222010000',name:'student_academic_verification'}]:[]),
  ...(kycCorrectionRecorded?[{version:'20261222170000',name:'kyc_document_correction'}]:[]),
  ...(notificationRecorded?[{version:'20261222190000',name:'notification_category_channels'}]:[]),
  ...(sponsorRecorded?[{version:'20261223010000',name:'sponsor_portal'}]:[]),
  ...(taxonomyRecorded?[{version:'20261224010000',name:'community_taxonomy'}]:[]),
  ...(reporterRecorded?[{version:'20261224020000',name:'news_reporter_group'}]:[]),
  ...(profileRecorded?[{version:'20261224030000',name:'profile_expansion'}]:[]),
  ...(socialInteractionsRecorded?[{version:'20261224040000',name:'social_interactions_and_feed_ads'}]:[]),
  ...(sponsorExpansionRecorded?[{version:'20261224050000',name:'sponsor_portal_expansion'}]:[]),
  ...(typesRecorded?[{version:'20261226010000',name:'sponsor_benefactor_types'}]:[]),
  ...(earlyAccessRecorded?[{version:'20261225010000',name:'early_access_waitlist'}]:[]),
  ...(avatarRecorded?[{version:'20261226020000',name:'profile_avatar_storage'}]:[]),
  ...(officialWelcomeRecorded?[{version:'20261227010000',name:'official_welcome_post'}]:[]),
  ...(cryptoInterestRecorded?[{version:'20261228010000',name:'crypto_interest_requests'}]:[]),
  ...(userSearchRecorded?[{version:'20261230010000',name:'user_search'}]:[]),
  ...(projectGokeRecorded?[{version:'20261231010000',name:'project_goke_brand'}]:[])
 ];
 if(sql.includes(' as device_installed'))return [{device_installed:deviceInstalled,device_action:deviceInstalled,device_policy:deviceInstalled}];
 if(sql.includes(' as trust_read'))return [{trust_read:false,trust_write:false,ungated_tables:0}];
 if(sql.startsWith('select to_regclass'))return [{installed,actions:installed,worker:installed,bucket:installed,schedule:installed}];
 if(sql.includes(' as profile_table')){
  assert.ok(sql.includes("save_sponsor_profile(uuid,text)") && sql.includes("save_sponsor_profile(uuid,text,text,text,text,text)"),'Sponsor base state must accept legacy and expanded profile RPC signatures.');
  assert.ok(sql.includes("create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid)") && sql.includes("create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)"),'Sponsor base state must accept legacy and expanded request RPC signatures.');
  return [{profile_table:sponsorInstalled,request_table:sponsorInstalled,showcase_view:sponsorInstalled,save_profile:sponsorInstalled,create_request:sponsorInstalled,review_request:sponsorInstalled,sponsor_media_purpose:sponsorInstalled,device_gate:sponsorInstalled}];
 }
 if(sql.includes(' as benefactor_type')){
  assert.ok(sql.includes("public.save_sponsor_profile(uuid,text,text,text,text,text)") && sql.includes("public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)"),'Sponsor expansion state must verify the expanded RPC signatures.');
  assert.ok(sql.includes("sponsor_profiles_benefactor_type_check") && sql.includes("sponsor_requests_support_type_check") && sql.includes("sponsor_requests_currency_check"),'Sponsor expansion state must verify the new constraints.');
  return [{benefactor_type:sponsorExpansionInstalled||sponsorExpansionPartial,title_role:sponsorExpansionInstalled,profile_country:sponsorExpansionInstalled,state_town:sponsorExpansionInstalled,support_type:sponsorExpansionInstalled,target_country:sponsorExpansionInstalled,currency:sponsorExpansionInstalled,benefactor_check:sponsorExpansionInstalled,support_check:sponsorExpansionInstalled,currency_check:sponsorExpansionInstalled,expanded_save_profile:sponsorExpansionInstalled,expanded_create_request:sponsorExpansionInstalled,legacy_save_removed:sponsorExpansionInstalled,legacy_create_removed:sponsorExpansionInstalled,showcase_expansion:sponsorExpansionInstalled}];
 }
 if(sql.includes(' as request_table'))return [{request_table:communityInstalled,access_type:communityInstalled,request_action:communityInstalled,review_action:communityInstalled,membership_action:communityInstalled,revoke_trigger:communityInstalled,revoke_trigger_category:categoryInstalled||communityInstalled}];
 if(sql.includes(' as general_group'))return [{general_group:communityInstalled,professional_groups:communityInstalled?8:0,private_requests:communityInstalled,no_direct_request_insert:communityInstalled,guarded_request:communityInstalled,guarded_review:communityInstalled,guarded_membership:communityInstalled,device_gate:communityInstalled}];
 if(sql.includes(' as posts'))return [{posts:socialInstalled,likes:socialInstalled,comments:socialInstalled,follows:socialInstalled,feed:socialInstalled,following_feed:socialInstalled,create_post:socialInstalled,like_action:socialInstalled,comment_action:socialInstalled,follow_action:socialInstalled,notice_targets:socialInstalled,device_gate:socialInstalled}];
 if(sql.includes(' as post_media'))return [{post_media:socialPhotoInstalled,social_media_purpose:socialPhotoInstalled,photo_post_action:socialPhotoInstalled}];
 if(sql.includes(' as post_edited'))return [{post_edited:socialInteractionsInstalled||socialInteractionsPartial,comment_parent:socialInteractionsInstalled,save_table:socialInteractionsInstalled,hide_table:socialInteractionsInstalled,mute_table:socialInteractionsInstalled,ad_campaigns:socialInteractionsInstalled,ad_entitlements:socialInteractionsInstalled,threaded_comment:socialInteractionsInstalled,save_action:socialInteractionsInstalled,hide_action:socialInteractionsInstalled,mute_action:socialInteractionsInstalled,edit_action:socialInteractionsInstalled,delete_action:socialInteractionsInstalled,feed_ads_action:socialInteractionsInstalled,device_gate:socialInteractionsInstalled}];
 if(sql.includes(' as browser_saves'))return [{browser_saves:badSocialInteractionGrants,browser_ads:false,browser_entitlements:false,browser_ads_read:false,browser_save_rpc:false}];
 if(sql.includes(' as institution_table')){
  assert.ok(sql.includes("to_regclass('public.institutions')"));
  assert.ok(!sql.includes("'public.institutions'::regclass"));
  return [{institution_table:studentDirectoryInstalled,campus_table:studentDirectoryInstalled,student_table:studentDirectoryInstalled,account_type:studentDirectoryInstalled,signup_trigger:true,directory_policy:studentDirectoryInstalled,campus_policy:studentDirectoryInstalled,student_owner_policy:studentDirectoryInstalled,directory_rls:studentDirectoryInstalled,campus_rls:studentDirectoryInstalled,student_rls:studentDirectoryInstalled}];
 }
 if(sql.includes(' as anon_directory_read'))return [{anon_directory_read:true,anon_directory_insert:false,campus_read:true,campus_update:false,student_self_read:true,student_insert:false,student_update:badStudentGrants,account_type_read:true,account_type_update:false}];
 if(sql.includes(' as application_table')){
  assert.ok(sql.includes("to_regclass('public.student_verifications')"));
  assert.ok(sql.includes("to_regclass('public.student_verification_documents')"));
  assert.ok(!sql.includes("'public.student_verifications'::regclass"));
  assert.ok(!sql.includes("'public.student_verification_documents'::regclass"));
  return [{application_table:studentAcademicInstalled,document_table:studentAcademicInstalled,start_action:studentAcademicInstalled,reserve_action:studentAcademicInstalled,complete_action:studentAcademicInstalled,submit_action:studentAcademicInstalled,review_action:studentAcademicInstalled,delete_queue_trigger:studentAcademicInstalled,application_rls:studentAcademicInstalled,document_rls:studentAcademicInstalled}];
 }
 if(sql.includes(' as application_read'))return [{application_read:false,application_insert:false,application_update:false,document_read:false,document_insert:false,document_update:false,start_rpc:false,review_rpc:false}];
 if(sql.includes(' as submission_table')){
  assert.ok(sql.includes("to_regclass('public.kyc_submissions')") && sql.includes("kyc_document_type_allowed") && sql.includes("sync_kyc_submission_after_application_write") && sql.includes("sync_kyc_document_contract_before_write") && sql.includes("kyc_cleanup_candidates") && sql.includes("storage.buckets"),'KYC correction state must verify tables, triggers, cleanup bucket contract and private bucket.');
  return [{submission_table:kycCorrectionInstalled||kycCorrectionPartial,document_submission:kycCorrectionInstalled,document_type:kycCorrectionInstalled,storage_path:kycCorrectionInstalled,cleanup_bucket:kycCorrectionInstalled,document_type_check:kycCorrectionInstalled,submission_trigger:kycCorrectionInstalled,document_trigger:kycCorrectionInstalled,get_submission:kycCorrectionInstalled,request_resubmission:kycCorrectionInstalled,submit_correction:kycCorrectionInstalled,cleanup_bucket_result:kycCorrectionInstalled,cleanup_queue_bucket:kycCorrectionInstalled,device_gate:kycCorrectionInstalled,private_bucket:kycCorrectionInstalled}];
 }
 if(sql.includes(' as browser_submissions')){
  assert.ok(sql.includes("public.kyc_get_submission()") && sql.includes("public.kyc_request_resubmission(uuid,text,text)") && sql.includes("public.kyc_submit_correction(uuid,text,text)"),'KYC correction grant checks must verify applicant and staff RPC signatures.');
  return [{browser_submissions:badKycGrants,browser_documents:false,anon_get_submission:false,browser_get_submission:true,browser_request_resubmission:true,browser_submit_correction:true,browser_cleanup:false,anon_request_resubmission:false,anon_submit_correction:false}];
 }
 if(sql.includes(' as category_constraint'))return [{category_constraint:notificationInstalled||notificationPartial,worker_kind:notificationInstalled}];
 if(sql.includes(' as category_notices'))return [{category_notices:false,anon_worker:badNotificationGrants,browser_worker:false}];
 if(sql.includes(' as browser_posts'))return [{browser_posts:false,browser_likes:false,browser_comments:false,browser_follows:false,browser_feed:false,browser_write:false,browser_media:false,browser_photo_write:false}];
 if(sql.includes(' as waitlist_table')){
  return [{waitlist_table:earlyAccessInstalled||earlyAccessPartial,grants_table:earlyAccessInstalled,badge_table:earlyAccessInstalled,privilege_table:earlyAccessInstalled,join_waitlist:earlyAccessInstalled,redeem_access:earlyAccessInstalled,apply_access:earlyAccessInstalled,early_status:earlyAccessInstalled,admin_list:earlyAccessInstalled,admin_update:earlyAccessInstalled,admin_grant:earlyAccessInstalled,admin_codes:earlyAccessInstalled,device_gate:earlyAccessInstalled,profile_badge_field:earlyAccessInstalled}];
 }
 if(sql.includes(' as browser_waitlist')){
  return [{browser_waitlist:badEarlyAccessGrants,browser_grants:false,browser_badges:false,browser_privileges:false,public_join:true,anon_redeem:false,user_redeem:true,user_apply:true,user_status:true,browser_admin_list:false,browser_admin_grant:false}];
 }
 if(sql.includes(' as expanded_types'))return [{expanded_types:typesInstalled||typesPartial,expanded_save:typesInstalled,safe_save:!badTypes}];
 if(sql.includes(' as browser_profiles')){
  assert.ok(sql.includes("save_sponsor_profile(uuid,text,text,text,text,text)") && sql.includes("create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)"),'Sponsor grant checks must use the expanded RPC signatures.');
  return [{browser_profiles:badSponsorGrants,browser_requests:false,browser_showcase:false,browser_save_profile:badSponsorRpcGrant,browser_create_request:badSponsorRpcGrant,browser_review_request:false}];
 }
 if(sql.includes(' as subgroup_count'))return [{subgroup_count:taxonomyInstalled?17:0,published_count:taxonomyInstalled?26:9}];
 if(sql.includes(' as reporter_table'))return [{reporter_table:reporterInstalled,submission_audience:reporterInstalled,article_audience:reporterInstalled,apply_action:reporterInstalled,review_action:reporterInstalled,submission_guard:reporterInstalled,free_base_accounts:reporterInstalled,device_gate:reporterInstalled}];
 if(sql.includes(' as browser_applications'))return [{browser_applications:false,browser_apply:false,browser_review:false}];
 if(sql.includes(' as expanded_profile'))return [{expanded_profile:profileInstalled,visibility_controls:profileInstalled,private_location:profileInstalled,get_profile:profileInstalled,save_profile:profileInstalled,save_photo:profileInstalled,location_device_gate:profileInstalled}];
 if(sql.includes(' as avatar_column'))return [{avatar_column:avatarInstalled||avatarPartial,save_avatar:avatarInstalled||avatarPartial,expanded_save:avatarInstalled||avatarPartial,avatar_details:avatarInstalled||avatarPartial,bucket:avatarInstalled||avatarPartial}];
 if(sql.includes(' as official_profile')){
  assert.ok(sql.includes("Project Goke Official") && sql.includes("Project Goke member") && sql.includes("signal-service-community") && sql.includes("pg_get_viewdef('public.social_post_feed'") && sql.includes("has_table_privilege('service_role','public.official_welcome_feed','SELECT')"),'Project Goke state must verify fixed profile, welcome post, community copy, feed view definitions and grants.');
  return [{official_profile:projectGokeInstalled||projectGokePartial,welcome_post:projectGokeInstalled||projectGokePartial,community_copy:projectGokeInstalled||projectGokePartial,social_view:projectGokeInstalled||projectGokePartial,official_view:projectGokeInstalled||projectGokePartial,following_view:projectGokeInstalled||projectGokePartial,feed_grants:projectGokeInstalled}];
 }
 if(sql.includes(' as welcome_post')){
  assert.ok(sql.includes("id='5f000000-0000-4000-8000-000000000002'")&&sql.includes("has_table_privilege('authenticated','public.official_welcome_feed','SELECT')"),'Official welcome state must verify the fixed post identity and browser-access restriction.');
  return [{welcome_post:officialWelcomeInstalled||officialWelcomePartial,welcome_view:officialWelcomeInstalled,browser_view:true,anon_view:true,service_view:officialWelcomeInstalled,feed_route:officialWelcomeInstalled}];
 }
 if(sql.includes(' as interest_table'))return [{interest_table:cryptoInterestInstalled||cryptoInterestPartial,register_action:cryptoInterestInstalled,status_action:cryptoInterestInstalled,device_gate:cryptoInterestInstalled}];
 if(sql.includes(' as crypto_browser_table'))return [{crypto_browser_table:badCryptoInterestGrants,crypto_browser_register:false,crypto_browser_status:false,crypto_anon_register:false,crypto_service_register:true}];
 if(sql.includes(' as search_rpc'))return [{search_rpc:userSearchInstalled||userSearchPartial,search_rate_limit:userSearchInstalled}];
 if(sql.includes(' as search_browser_rpc'))return [{search_browser_rpc:true,search_anon_rpc:badUserSearchGrants,search_service_rpc:true}];
 if(sql.includes(' as browser_location'))return [{browser_location:badProfileGrants,browser_save:false,browser_save_expanded:false,browser_avatar:false,browser_photo_path:false,browser_avatar_path:false}];
 if(sql.startsWith('select has_table'))return [{browser_chat:granted,browser_notices:false,browser_tokens:false,browser_rpc:false}];
 assert.ok(sql.startsWith('begin;'));
 assert.ok(sql.includes("insert into supabase_migrations.schema_migrations"));
 assert.ok(sql.trimEnd().endsWith('commit;'));
 writes++;
 const version=sql.match(/insert into supabase_migrations\.schema_migrations\(version,name,statements\) values\('(\d{14})'/)[1];
 appliedVersions.push(version);
 if(sql.includes("values('20261019090623'")){deviceInstalled=true;deviceRecorded=true;}
 else if(sql.includes("values('20261104040507'")){communityInstalled=true;}
 else if(sql.includes("values('20261104040517'")){categoryInstalled=true;}
 else if(sql.includes("values('20261219090000'")){socialInstalled=true;socialRecorded=true;}
 else if(sql.includes("values('20261219120000'")){socialPhotoInstalled=true;socialPhotoRecorded=true;}
 else if(sql.includes("values('20261221010000'")){studentDirectoryInstalled=true;studentDirectoryRecorded=true;}
 else if(sql.includes("values('20261222010000'")){studentAcademicInstalled=true;studentAcademicRecorded=true;}
 else if(sql.includes("values('20261222170000'")){assert.ok(sql.includes("'kyc_document_correction'")&&sql.includes('create table public.kyc_submissions'));kycCorrectionInstalled=true;kycCorrectionRecorded=true;}
 else if(sql.includes("values('20261222190000'")){assert.ok(sql.includes("'notification_category_channels'")&&sql.includes("'reminder'")&&sql.includes("'kind',n.kind"));notificationInstalled=true;notificationRecorded=true;}
 else if(sql.includes("values('20261223010000'")){sponsorInstalled=true;sponsorRecorded=true;}
 else if(sql.includes("values('20261224010000'")){taxonomyInstalled=true;taxonomyRecorded=true;}
 else if(sql.includes("values('20261224020000'")){reporterInstalled=true;reporterRecorded=true;}
 else if(sql.includes("values('20261224030000'")){profileInstalled=true;profileRecorded=true;}
 else if(sql.includes("values('20261224040000'")){socialInteractionsInstalled=true;socialInteractionsRecorded=true;}
 else if(sql.includes("values('20261224050000'")){assert.ok(sql.includes("'sponsor_portal_expansion'")&&sql.includes('sponsor_profiles_benefactor_type_check')&&sql.includes('sponsor_requests_currency_check'));sponsorExpansionInstalled=true;sponsorExpansionRecorded=true;}
 else if(sql.includes("values('20261225010000'")){assert.ok(sql.includes("'early_access_waitlist'")&&sql.includes('create table public.waitlist_signups')&&sql.includes('profile_badges')&&sql.includes('admin_generate_early_access_grant'));earlyAccessInstalled=true;earlyAccessRecorded=true;}
 else if(sql.includes("values('20261226010000'")){assert.ok(sql.includes("'sponsor_benefactor_types'")&&sql.includes('Community Group'));typesInstalled=typesRecorded=true;}
 else if(sql.includes("values('20261226020000'")){assert.ok(sql.includes("'profile_avatar_storage'")&&sql.includes('profile-photos')&&sql.includes('save_profile_avatar')&&sql.includes('avatar_url'));avatarInstalled=true;avatarRecorded=true;}
 else if(sql.includes("values('20261227010000'")){assert.ok(sql.includes("'official_welcome_post'")&&sql.includes('official_welcome_feed')&&sql.includes('5f000000-0000-4000-8000-000000000002')&&sql.includes('5f000000-0000-4000-8000-000000000001'));officialWelcomeInstalled=true;officialWelcomeRecorded=true;}
 else if(sql.includes("values('20261228010000'")){assert.ok(sql.includes("'crypto_interest_requests'")&&sql.includes('create table public.crypto_interest_requests')&&sql.includes('register_crypto_interest')&&sql.includes('get_crypto_interest_status'));cryptoInterestInstalled=true;cryptoInterestRecorded=true;}
 else if(sql.includes("values('20261230010000'")){assert.ok(sql.includes("'user_search'")&&sql.includes('search_users')&&sql.includes('product:search_users'));userSearchInstalled=true;userSearchRecorded=true;}
 else if(sql.includes("values('20261231010000'")){assert.ok(sql.includes("'project_goke_brand'")&&sql.includes('Project Goke Official')&&sql.includes('Project Goke member')&&sql.includes('Welcome to Project Goke!')&&sql.includes('signal-service-community'));projectGokeInstalled=true;projectGokeRecorded=true;}
 else{installed=true;recorded=true;}
 return [];
};
const args={token:'fixture-token',projectRef:'gnzjjlwkzouppyrmxtoq',queryFn,readFile:path=>readFile(new URL('../'+path,import.meta.url),'utf8'),log:()=>{}};
await assert.rejects(prepareBackend(args),/pending/);
assert.equal(writes,0);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,23);
assert.deepEqual(appliedVersions,[
 '20261019032619','20261019090623',
 '20261104040507','20261104040517',
 '20261219090000','20261219120000',
 '20261221010000','20261222010000',
 '20261222170000','20261222190000',
 '20261223010000',
 '20261224010000','20261224020000','20261224030000','20261224040000','20261224050000','20261225010000','20261226010000','20261226020000','20261227010000','20261228010000','20261230010000','20261231010000'
],'Pending migrations must be applied in filename version order, with profile expansion before social interactions, benefactor types, profile avatar storage, the official welcome post, crypto interest requests, user search and the Project Goke brand copy last.');
await prepareBackend({...args,apply:true});
assert.equal(writes,23);
timestampedSocialHistory=true;
await prepareBackend(args);
assert.equal(writes,23);
timestampedSocialHistory=false;
timestampedStudentHistory=true;
await prepareBackend(args);
assert.equal(writes,23);
timestampedStudentHistory=false;
socialRecorded=false;
await assert.rejects(prepareBackend({...args,apply:true}),/Social objects exist without a matching migration record.*posts=true.*device_gate=true.*Related migration history: 20261219120000:social_post_photos/);
assert.equal(writes,23);
socialRecorded=true;
badStudentGrants=true;await assert.rejects(prepareBackend(args),/Unexpected institution directory/);badStudentGrants=false;
badSponsorGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to sponsor/);badSponsorGrants=false;
badSponsorRpcGrant=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to sponsor/);badSponsorRpcGrant=false;
taxonomyRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Nigerian community subgroups exist without a matching migration record/);taxonomyRecorded=true;
reporterRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/News reporter objects exist without a matching migration record/);reporterRecorded=true;
profileRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Profile expansion objects exist without a matching migration record/);profileRecorded=true;
socialInteractionsPartial=true;socialInteractionsRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Social interaction objects exist without a matching migration record/);socialInteractionsPartial=false;socialInteractionsRecorded=true;
sponsorExpansionRecorded=false;sponsorExpansionPartial=true;await assert.rejects(prepareBackend({...args,apply:true}),/Sponsor Portal expansion objects exist without a matching migration record/);sponsorExpansionPartial=false;sponsorExpansionRecorded=true;
earlyAccessPartial=true;earlyAccessRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Early access waitlist objects exist without a matching migration record/);earlyAccessPartial=false;earlyAccessRecorded=true;
kycCorrectionPartial=true;kycCorrectionRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/KYC correction objects exist without a matching migration record/);kycCorrectionPartial=false;kycCorrectionRecorded=true;
notificationPartial=true;notificationRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Notification category objects exist without a matching migration record/);notificationPartial=false;notificationRecorded=true;
assert.equal(writes,23);
kycCorrectionInstalled=false;await assert.rejects(prepareBackend(args),/KYC document correction migration history exists/);kycCorrectionInstalled=true;
notificationInstalled=false;await assert.rejects(prepareBackend(args),/Notification category migration history exists/);notificationInstalled=true;
badProfileGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to private profile/);badProfileGrants=false;
badSocialInteractionGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to social interaction or feed ad data/);badSocialInteractionGrants=false;
badKycGrants=true;await assert.rejects(prepareBackend(args),/Unexpected KYC correction access grants/);badKycGrants=false;
badNotificationGrants=true;await assert.rejects(prepareBackend(args),/Unexpected notification category grants/);badNotificationGrants=false;
sponsorExpansionInstalled=false;sponsorExpansionRecorded=false;
await assert.rejects(prepareBackend(args),/Sponsor Portal expansion migration is pending/);
assert.equal(writes,23);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,24);
assert.equal(appliedVersions.at(-1),'20261224050000');
await prepareBackend(args);
assert.equal(writes,24);
earlyAccessInstalled=false;earlyAccessRecorded=false;
await assert.rejects(prepareBackend(args),/Early access waitlist migration is pending/);
assert.equal(writes,24);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,25);
assert.equal(appliedVersions.at(-1),'20261225010000');
await prepareBackend(args);
assert.equal(writes,25);
typesInstalled=typesRecorded=false;
await assert.rejects(prepareBackend(args),/Sponsor benefactor types migration is pending/);
typesPartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/Unrecorded sponsor benefactor/);
typesPartial=false;
assert.equal(writes,25);
await prepareBackend({...args,apply:true});
assert.equal(writes,26);
avatarInstalled=false;avatarRecorded=false;
await assert.rejects(prepareBackend(args),/Profile avatar storage migration is pending/);
assert.equal(writes,26);
avatarPartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/Profile avatar storage objects exist without a matching migration record/);
avatarPartial=false;
assert.equal(writes,26);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,27);
assert.equal(appliedVersions.at(-1),'20261226020000');
await prepareBackend(args);
assert.equal(writes,27);
officialWelcomeInstalled=false;officialWelcomeRecorded=false;
await assert.rejects(prepareBackend(args),/Official welcome post migration is pending/);
assert.equal(writes,27);
officialWelcomePartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/Official welcome post objects exist without a matching migration record/);
officialWelcomePartial=false;
assert.equal(writes,27);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,28);
assert.equal(appliedVersions.at(-1),'20261227010000');
await prepareBackend(args);
assert.equal(writes,28);
cryptoInterestInstalled=false;cryptoInterestRecorded=false;
await assert.rejects(prepareBackend(args),/Crypto interest migration is pending/);
assert.equal(writes,28);
cryptoInterestPartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/Crypto interest objects exist without a matching migration record/);
cryptoInterestPartial=false;
assert.equal(writes,28);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,29);
assert.equal(appliedVersions.at(-1),'20261228010000');
await prepareBackend(args);
assert.equal(writes,29);
userSearchInstalled=false;userSearchRecorded=false;
await assert.rejects(prepareBackend(args),/User search migration is pending/);
assert.equal(writes,29);
userSearchPartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/User search objects exist without a matching migration record/);
userSearchPartial=false;
userSearchInstalled=true;userSearchRecorded=true;
badUserSearchGrants=true;
await assert.rejects(prepareBackend(args),/Unexpected user search access grants/);
badUserSearchGrants=false;
assert.equal(writes,29);
projectGokeInstalled=false;projectGokeRecorded=false;
await assert.rejects(prepareBackend(args),/Project Goke brand migration is pending/);
assert.equal(writes,29);
projectGokePartial=true;
await assert.rejects(prepareBackend({...args,apply:true}),/Project Goke brand objects exist without a matching migration record/);
projectGokePartial=false;
projectGokeInstalled=true;
projectGokeInstalled=false;
assert.equal(writes,29);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});
assert.equal(writes,30);
assert.equal(appliedVersions.at(-1),'20261231010000');
await prepareBackend(args);
assert.equal(writes,30);
projectGokeInstalled=false;
await assert.rejects(prepareBackend(args),/Project Goke brand migration history exists/);
projectGokeInstalled=true;
badTypes=true;
await assert.rejects(prepareBackend(args),/Unsafe sponsor profile grants/);
badTypes=false;
badEarlyAccessGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to early access/);badEarlyAccessGrants=false;
badCryptoInterestGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to crypto interest requests/);badCryptoInterestGrants=false;
recorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/partial deployment/);
recorded=true;granted=true;await assert.rejects(prepareBackend(args),/Unexpected browser access/);
await assert.rejects(prepareBackend({...args,queryFn:async()=>[]}),/foundation migrations/);
granted=false;
assert.deepEqual(await prepareBackend({...args,projectRef:'https://gnzjjlwkzouppyrmxtoq.supabase.co'}),{ready:true});
console.log('Backend deployment guard checks passed: KYC document correction, notification category channels, sponsor portal, sponsor expansion, early access waitlist, profile avatar storage, official welcome post, crypto interest request, user search and Project Goke brand migrations apply transactionally once in version order, reruns skip schema, partial schemas and unsafe directory/student/KYC/notification/profile/social/sponsor/early-access/avatar/official-welcome/crypto-interest/user-search/Project-Goke copies and grants are rejected, and existing backend guards remain enforced. API responses are fixtures.');
