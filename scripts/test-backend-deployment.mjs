import assert from 'node:assert/strict';
import {prepareBackend} from './deploy-backend.mjs';
import {readFile} from 'node:fs/promises';
const baseline=['20261018221340','20261018221342','20261018221344','20261018221356','20261018222215','20261018223425','20261018233355','20261018233417'].map(version=>({version,name:'foundation'}));
let installed=false,recorded=false,writes=0,granted=false,deviceInstalled=false,deviceRecorded=false,communityInstalled=false,categoryInstalled=false,socialInstalled=false,socialRecorded=false,socialPhotoInstalled=false,socialPhotoRecorded=false,studentDirectoryInstalled=false,studentDirectoryRecorded=false,studentAcademicInstalled=false,studentAcademicRecorded=false,badStudentGrants=false,timestampedSocialHistory=false,timestampedStudentHistory=false,sponsorInstalled=false,sponsorRecorded=false,badSponsorGrants=false,badSponsorRpcGrant=false,sponsorExpansionInstalled=false,sponsorExpansionRecorded=false,sponsorExpansionPartial=false,taxonomyInstalled=false,taxonomyRecorded=false,reporterInstalled=false,reporterRecorded=false,profileInstalled=false,profileRecorded=false,badProfileGrants=false;
const queryFn=async sql=>{
	 if(sql.startsWith('select version'))return [...baseline,...(recorded?[{version:'20261019032619',name:'messaging_notifications_media'}]:[]),...(deviceRecorded?[{version:'20261019090623',name:'device_email_verification'}]:[]),...(communityInstalled?[{version:'20261104040507',name:'professional_communities'}]:[]),...(categoryInstalled?[{version:'20261104040517',name:'community_category_revoke'}]:[]),...(socialRecorded?[{version:timestampedSocialHistory?'20261219121727':'20261219090000',name:'social_experience_foundation'}]:[]),...(socialPhotoRecorded?[{version:timestampedSocialHistory?'20261219121746':'20261219120000',name:'social_post_photos'}]:[]),...(studentDirectoryRecorded?[{version:timestampedStudentHistory?'20261221094512':'20261221010000',name:'student_registration_directory'}]:[]),...(studentAcademicRecorded?[{version:timestampedStudentHistory?'20261222121540':'20261222010000',name:'student_academic_verification'}]:[]),...(sponsorRecorded?[{version:'20261223010000',name:'sponsor_portal'}]:[]),...(taxonomyRecorded?[{version:'20261224010000',name:'community_taxonomy'}]:[]),...(reporterRecorded?[{version:'20261224020000',name:'news_reporter_group'}]:[]),...(profileRecorded?[{version:'20261224030000',name:'profile_expansion'}]:[]),...(sponsorExpansionRecorded?[{version:'20261224050000',name:'sponsor_portal_expansion'}]:[])];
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
 if(sql.includes(' as institution_table')){assert.ok(sql.includes("to_regclass('public.institutions')"));assert.ok(!sql.includes("'public.institutions'::regclass"));return [{institution_table:studentDirectoryInstalled,campus_table:studentDirectoryInstalled,student_table:studentDirectoryInstalled,account_type:studentDirectoryInstalled,signup_trigger:true,directory_policy:studentDirectoryInstalled,campus_policy:studentDirectoryInstalled,student_owner_policy:studentDirectoryInstalled,directory_rls:studentDirectoryInstalled,campus_rls:studentDirectoryInstalled,student_rls:studentDirectoryInstalled}];}
 if(sql.includes(' as anon_directory_read'))return [{anon_directory_read:true,anon_directory_insert:false,campus_read:true,campus_update:false,student_self_read:true,student_insert:false,student_update:badStudentGrants,account_type_read:true,account_type_update:false}];
 if(sql.includes(' as application_table')){assert.ok(sql.includes("to_regclass('public.student_verifications')"));assert.ok(sql.includes("to_regclass('public.student_verification_documents')"));assert.ok(!sql.includes("'public.student_verifications'::regclass"));assert.ok(!sql.includes("'public.student_verification_documents'::regclass"));return [{application_table:studentAcademicInstalled,document_table:studentAcademicInstalled,start_action:studentAcademicInstalled,reserve_action:studentAcademicInstalled,complete_action:studentAcademicInstalled,submit_action:studentAcademicInstalled,review_action:studentAcademicInstalled,delete_queue_trigger:studentAcademicInstalled,application_rls:studentAcademicInstalled,document_rls:studentAcademicInstalled}];}
 if(sql.includes(' as application_read'))return [{application_read:false,application_insert:false,application_update:false,document_read:false,document_insert:false,document_update:false,start_rpc:false,review_rpc:false}];
 if(sql.includes(' as browser_posts'))return [{browser_posts:false,browser_likes:false,browser_comments:false,browser_follows:false,browser_feed:false,browser_write:false,browser_media:false,browser_photo_write:false}];
 if(sql.includes(' as browser_profiles')){
  assert.ok(sql.includes("save_sponsor_profile(uuid,text,text,text,text,text)") && sql.includes("create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid)"),'Sponsor grant checks must use the expanded RPC signatures.');
  return [{browser_profiles:badSponsorGrants,browser_requests:false,browser_showcase:false,browser_save_profile:badSponsorRpcGrant,browser_create_request:badSponsorRpcGrant,browser_review_request:false}];
 }
 if(sql.includes(' as subgroup_count'))return [{subgroup_count:taxonomyInstalled?17:0,published_count:taxonomyInstalled?26:9}];
 if(sql.includes(' as reporter_table'))return [{reporter_table:reporterInstalled,submission_audience:reporterInstalled,article_audience:reporterInstalled,apply_action:reporterInstalled,review_action:reporterInstalled,submission_guard:reporterInstalled,free_base_accounts:reporterInstalled,device_gate:reporterInstalled}];
 if(sql.includes(' as browser_applications'))return [{browser_applications:false,browser_apply:false,browser_review:false}];
 if(sql.includes(' as expanded_profile'))return [{expanded_profile:profileInstalled,visibility_controls:profileInstalled,private_location:profileInstalled,get_profile:profileInstalled,save_profile:profileInstalled,save_photo:profileInstalled,location_device_gate:profileInstalled}];
 if(sql.includes(' as browser_location'))return [{browser_location:badProfileGrants,browser_save:false,browser_photo_path:false}];
 if(sql.startsWith('select has_table'))return [{browser_chat:granted,browser_notices:false,browser_tokens:false,browser_rpc:false}];
	 assert.ok(sql.startsWith('begin;'));assert.ok(sql.includes("insert into supabase_migrations.schema_migrations"));assert.ok(sql.trimEnd().endsWith('commit;'));writes++;if(sql.includes("values('20261019090623'")){deviceInstalled=true;deviceRecorded=true;}else if(sql.includes("values('20261104040507'")){communityInstalled=true;}else if(sql.includes("values('20261104040517'")){categoryInstalled=true;}else if(sql.includes("values('20261219090000'")){socialInstalled=true;socialRecorded=true;}else if(sql.includes("values('20261219120000'")){socialPhotoInstalled=true;socialPhotoRecorded=true;}else if(sql.includes("values('20261221010000'")){studentDirectoryInstalled=true;studentDirectoryRecorded=true;}else if(sql.includes("values('20261222010000'")){studentAcademicInstalled=true;studentAcademicRecorded=true;}else if(sql.includes("values('20261223010000'")){sponsorInstalled=true;sponsorRecorded=true;}else if(sql.includes("values('20261224010000'")){taxonomyInstalled=true;taxonomyRecorded=true;}else if(sql.includes("values('20261224020000'")){reporterInstalled=true;reporterRecorded=true;}else if(sql.includes("values('20261224030000'")){profileInstalled=true;profileRecorded=true;}else if(sql.includes("values('20261224050000'")){assert.ok(sql.includes("'sponsor_portal_expansion'")&&sql.includes('sponsor_profiles_benefactor_type_check')&&sql.includes('sponsor_requests_currency_check'));sponsorExpansionInstalled=true;sponsorExpansionRecorded=true;}else{installed=true;recorded=true;}return [];
};
const args={token:'fixture-token',projectRef:'gnzjjlwkzouppyrmxtoq',queryFn,readFile:path=>readFile(new URL('../'+path,import.meta.url),'utf8'),log:()=>{}};
await assert.rejects(prepareBackend(args),/pending/);assert.equal(writes,0);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});assert.equal(writes,13);
await prepareBackend({...args,apply:true});assert.equal(writes,13);
timestampedSocialHistory=true;
await prepareBackend(args);assert.equal(writes,13);
timestampedSocialHistory=false;
timestampedStudentHistory=true;
await prepareBackend(args);assert.equal(writes,13);
timestampedStudentHistory=false;
socialRecorded=false;
await assert.rejects(prepareBackend({...args,apply:true}),/Social objects exist without a matching migration record.*posts=true.*device_gate=true.*Related migration history: 20261219120000:social_post_photos/);
assert.equal(writes,13);
socialRecorded=true;
badStudentGrants=true;await assert.rejects(prepareBackend(args),/Unexpected institution directory/);badStudentGrants=false;
badSponsorGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to sponsor/);badSponsorGrants=false;
badSponsorRpcGrant=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to sponsor/);badSponsorRpcGrant=false;
taxonomyRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Nigerian community subgroups exist without a matching migration record/);taxonomyRecorded=true;
reporterRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/News reporter objects exist without a matching migration record/);reporterRecorded=true;
profileRecorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/Profile expansion objects exist without a matching migration record/);profileRecorded=true;
sponsorExpansionRecorded=false;sponsorExpansionPartial=true;await assert.rejects(prepareBackend({...args,apply:true}),/Sponsor Portal expansion objects exist without a matching migration record/);sponsorExpansionPartial=false;sponsorExpansionRecorded=true;
assert.equal(writes,13);
badProfileGrants=true;await assert.rejects(prepareBackend(args),/Unexpected browser access to private profile/);badProfileGrants=false;
sponsorExpansionInstalled=false;sponsorExpansionRecorded=false;
await assert.rejects(prepareBackend(args),/Sponsor Portal expansion migration is pending/);assert.equal(writes,13);
assert.deepEqual(await prepareBackend({...args,apply:true}),{ready:true});assert.equal(writes,14);
await prepareBackend(args);assert.equal(writes,14);
recorded=false;await assert.rejects(prepareBackend({...args,apply:true}),/partial deployment/);
recorded=true;granted=true;await assert.rejects(prepareBackend(args),/Unexpected browser access/);
await assert.rejects(prepareBackend({...args,queryFn:async()=>[]}),/foundation migrations/);
granted=false;
assert.deepEqual(await prepareBackend({...args,projectRef:'https://gnzjjlwkzouppyrmxtoq.supabase.co'}),{ready:true});
console.log('Backend deployment guard checks passed: student, sponsor and sponsor expansion migrations apply transactionally once, reruns skip schema, partial schemas and unsafe directory/student/sponsor grants are rejected, and existing backend guards remain enforced. API responses are fixtures.');
