import { authenticateRequest, consumeLimit, requireStaffSession, requireStudentReviewerAccess, defaultAllowedOrigins, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';

const serviceCategories = new Set(['Home repairs','Learning','Events','Transport','Food','Technology','Personal services','Other']);
const campaignTypes = new Set(['survey','app_test','website_test','game_test']);
const newsCategories = new Set(['Community','Education','Business','Public services','Technology','Other']);
const sponsorBenefactorTypes = new Set(['Company','Church','Mosque','Traditional Ruler (Oba/Palace)','Community Group','Individual','International']);
const sponsorSupportTypes = new Set(['Textbooks','Scholarship','Fees','Equipment','Community program']);
const sponsorCurrencies = new Set(['NGN','USD','GBP','EUR']);

type Role = 'admin' | 'moderator' | 'editor' | 'community_moderator' | 'campaign_reviewer' | 'finance_reviewer' | 'provider';
function text(value: unknown, min: number, max: number, label: string): string {
  if (typeof value !== 'string') throw new HttpError(400, `${label} is required.`);
  const out = value.trim();
  if (out.length < min || out.length > max) throw new HttpError(400, `${label} must be between ${min} and ${max} characters.`);
  return out;
}
function uuid(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new HttpError(400, `${label} is invalid.`);
  return value;
}
function validStudentImage(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/jpeg') return bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/png') return bytes.length > 8 && [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
  if (mime === 'image/webp') return bytes.length > 12 && new TextDecoder().decode(bytes.slice(0,4))==='RIFF' && new TextDecoder().decode(bytes.slice(8,12))==='WEBP';
  return false;
}
function safeHttpsUrl(value: unknown, label: string): string {
  const raw = text(value, 12, 2000, label);
  let url: URL;
  try { url = new URL(raw); } catch { throw new HttpError(400, `${label} must be a valid HTTPS link.`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port && !['443'].includes(url.port)) throw new HttpError(400, `${label} must be a normal HTTPS link without login details or a custom port.`);
  return url.toString();
}
async function hasRole(admin: ReturnType<typeof Object>, userId: string, roles: Role[]): Promise<boolean> {
  const client = admin as { from: (table: string) => any };
  const { data, error } = await client.from('user_roles').select('role').eq('user_id', userId).in('role', roles);
  if (error) throw new Error('Role check failed.');
  return Array.isArray(data) && data.length > 0;
}

async function requireAdultVerified(admin: any, userId: string): Promise<void> {
  const { data, error } = await admin.from('profiles').select('adult_verified_at').eq('id', userId).maybeSingle();
  if (error) throw new Error('Age-verification status could not be checked.');
  if (!data?.adult_verified_at) throw new HttpError(403, 'This action requires independent adult verification. A self-confirmation checkbox is not enough.');
}

async function audit(admin: ReturnType<typeof Object>, actorId: string, action: string, targetType: string, targetId: string, metadata: Record<string, unknown> = {}) {
  const client = admin as { from: (table: string) => any };
  const { error } = await client.from('audit_events').insert({ actor_user_id: actorId, action, target_type: targetType, target_id: targetId, metadata });
  if (error) throw new Error('Audit event could not be recorded.');
}

async function handleProductRequest(req: Request): Promise<Response> {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin, caller: scopedCaller, roles, aal } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    const action = text(body.action, 2, 60, 'Action');
    const caller = admin as any;
    const supportedActions = new Set(["get_account_access", "get_billing_status", "get_operations_queue", "review_privacy_request", "manage_account_access", "record_account_verification", "create_service_listing", "manage_owned_service_listing", "create_service_inquiry", "get_my_service_inquiries", "send_service_message", "update_service_inquiry_status", "submit_service_review", "review_service_review", "review_service_listing", "create_community", "publish_community", "join_community", "leave_community", "request_community_occupation_access", "get_my_community_occupation_access", "review_community_occupation_request", "moderate_community_post", "moderate_community_member", "create_community_post", "submit_news", "resubmit_news_submission", "review_news_submission", "revise_news_article", "create_campaign", "review_earning_campaign", "get_my_age_status", "apply_campaign", "submit_campaign_evidence", "submit_campaign_appeal", "review_campaign_appeal", "review_campaign_application", "review_campaign_evidence", "confirm_campaign_funding", "get_reward_balance", "request_payout", "review_payout", "create_crypto_campaign", "set_crypto_campaign_status", "get_product_review_queue", "unblock_user", "block_user_from_post", "block_user", "create_social_post", "set_social_post_like", "create_social_comment", "set_user_follow", "get_social_profile", "get_social_comments", "get_social_connections", "set_social_post_save", "set_social_post_hide", "set_social_author_mute", "update_social_post", "delete_social_post", "get_feed_ads", "get_student_verification", "start_student_verification", "reserve_student_verification_document", "complete_student_verification_document", "submit_student_verification", "withdraw_student_verification", "get_student_verification_queue", "read_student_verification_document", "review_student_verification", "get_sponsor_workspace", "save_sponsor_profile", "create_sponsor_request", "get_sponsor_review_queue", "review_sponsor_request", "get_news_reporter_status", "apply_news_reporter", "get_news_reporter_queue", "review_news_reporter", "get_profile_details", "save_profile_details", "save_profile_photo", "save_profile_avatar", "get_profile_photo", "register_crypto_interest", "get_crypto_interest_status", "get_waitlist_signups", "update_waitlist_signup", "get_early_access_grants", "generate_early_access_grants", "get_my_blocked_users", "report_profile", "search_users"]);
    if (!supportedActions.has(action)) throw new HttpError(400, 'We could not complete that request.');
    const staffActions = new Set(['get_product_review_queue','get_operations_queue','record_account_verification','review_privacy_request','manage_account_access','review_service_review','review_service_listing','create_community','publish_community','review_community_occupation_request','moderate_community_post','moderate_community_member','review_news_submission','revise_news_article','review_earning_campaign','review_campaign_appeal','review_campaign_application','review_campaign_evidence','confirm_campaign_funding','review_payout','create_crypto_campaign','set_crypto_campaign_status','get_student_verification_queue','read_student_verification_document','review_student_verification','get_sponsor_review_queue','review_sponsor_request','get_news_reporter_queue','review_news_reporter','get_waitlist_signups','update_waitlist_signup','get_early_access_grants','generate_early_access_grants']);
    if (staffActions.has(action)) { requireStaffSession(roles, aal); await consumeLimit(admin, `user:${user.id}`, 'api:admin'); }
    else if (action === 'search_users') { await consumeLimit(admin, `user:${user.id}`, 'product:search_users'); }
    else if (!action.startsWith('get_')) { await consumeLimit(admin, `user:${user.id}`, 'api:write'); await consumeLimit(admin, `user:${user.id}`, `product:${action}`); }

    if (action === 'record_account_verification') {
      if (typeof body.verified !== 'boolean') throw new HttpError(400,'Choose a verification decision.');
      const { data, error } = await caller.rpc('record_account_verification', { p_actor_id:user.id,p_user_id:uuid(body.userId,'User'),p_type:text(body.type,5,30,'Verification type'),p_verified:body.verified,p_reference:text(body.reference,8,240,'Independent evidence reference'),p_reason:text(body.reason,10,1000,'Review reason'),p_destination_ref:body.destinationRef?text(body.destinationRef,8,240,'Destination reference'):null,p_masked_label:body.maskedLabel?text(body.maskedLabel,3,120,'Masked destination label'):null });
      if(error) throw new HttpError(error.code==='42501'?403:409,'Verification could not be recorded. Confirm permissions, an independent reviewer and the verified account details.');
      return jsonResponse({data},200,req);
    }
    if (action === 'get_account_access') return jsonResponse({ data: { roles, aal } }, 200, req);

    if (action === 'get_billing_status') {
      const { data: entitlement, error } = await caller.from('ad_reduction_entitlements')
        .select('tier,status,starts_at,ends_at')
        .eq('user_id', user.id).maybeSingle();
      if (error) throw new Error('Your plan could not be loaded.');
      const endTime = entitlement?.ends_at ? Date.parse(entitlement.ends_at) : NaN;
      const active = Boolean(entitlement) && entitlement.status === 'active' && (!Number.isFinite(endTime) || endTime > Date.now());
      const status = !entitlement ? 'none' : active ? 'active' : entitlement.status === 'active' ? 'expired' : entitlement.status;
      const tier = active && (entitlement.tier === 'plus' || entitlement.tier === 'premium') ? entitlement.tier : 'free';
      return jsonResponse({ data: {
        tier,
        status,
        starts_at: entitlement?.starts_at ?? null,
        ends_at: entitlement?.ends_at ?? null,
      } }, 200, req);
    }

    if (action === 'get_operations_queue') {
      const queue: Record<string, unknown> = {};
      if (roles.some(role => ['admin','moderator'].includes(role))) {
        const { data, error } = await caller.rpc('get_report_queue', { p_actor_user_id: user.id, p_limit: 50 });
        if (error) throw new Error('Reports could not be loaded.');
        queue.reports = data ?? [];
      }
      if (roles.some(role => ['admin','support'].includes(role))) {
        const { data, error } = await caller.from('privacy_requests').select('id,user_id,request_type,details,status,created_at,decision_reason').in('status',['received','reviewing']).order('created_at').limit(50);
        if (error) throw new Error('Privacy requests could not be loaded.');
        queue.privacyRequests = data ?? [];
      }
      if (roles.includes('admin')) {
        const { data, error } = await caller.rpc('read_audit_events', { p_actor_user_id: user.id, p_limit: 50 });
        if (error) throw new Error('Audit history could not be loaded.');
        queue.audit = data ?? [];
      }
      return jsonResponse({ data: queue }, 200, req);
    }
    if (action === 'review_privacy_request') {
      const { data, error } = await caller.rpc('review_privacy_request', { p_actor_id: user.id, p_request_id: uuid(body.id,'Privacy request'), p_status: text(body.status,5,25,'Status'), p_reason: text(body.reason,5,1000,'Reason'), p_reference: body.reference ? text(body.reference,8,240,'Fulfilment reference') : null });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The privacy decision could not be saved. Completion requires a reviewed request and a fulfilment reference.');
      return jsonResponse({data},200,req);
    }
    if (action === 'manage_account_access') {
      if (!roles.includes('admin')) throw new HttpError(403, 'Administrator access is required to manage account access.');
      const { data, error } = await caller.rpc('manage_account_access', { p_actor_id:user.id,p_user_id:uuid(body.userId,'User'),p_role:body.role == null ? null : text(body.role,3,30,'Role'),p_grant:typeof body.grant === 'boolean' ? body.grant : null,p_suspend:typeof body.suspended === 'boolean' ? body.suspended : null,p_reason:text(body.reason,5,1000,'Reason') });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The account change was not allowed. You cannot manage your own access or assign the administrator role here.');
      return jsonResponse({data},200,req);
    }


    if (action === 'create_service_listing') {
      await requireAdultVerified(admin, user.id);
      const businessName = text(body.businessName, 2, 120, 'Business name');
      const category = text(body.category, 2, 40, 'Category');
      const description = text(body.description, 20, 1600, 'Description');
      const area = text(body.area, 2, 80, 'Broad area');
      const priceNote = body.priceNote == null || body.priceNote === '' ? null : text(body.priceNote, 1, 160, 'Price note');
      if (!serviceCategories.has(category)) throw new HttpError(400, 'Choose a listed service category.');
      const { count, error: countError } = await caller.from('service_listings').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).in('status', ['pending','approved']);
      if (countError) throw new Error('Could not check your current listings.');
      if ((count ?? 0) >= 5) throw new HttpError(429, 'You can have up to five active or pending service listings.');
      const { data, error } = await caller.from('service_listings').insert({ owner_id: user.id, business_name: businessName, category_key: category, description, broad_area: area, price_note: priceNote }).select('id,status').single();
      if (error) throw new Error('Your service listing could not be saved.');
      return jsonResponse({ data, message: 'Your listing was sent for review. It will not appear publicly until approved.' }, 201, req);
    }
    if (action === 'manage_owned_service_listing') {
      await requireAdultVerified(admin, user.id);
      const mode = text(body.mode, 4, 8, 'Listing action');
      if (!['edit','withdraw'].includes(mode)) throw new HttpError(400, 'Choose edit or withdraw.');
      const { data, error } = await caller.rpc('manage_owned_service_listing', {
        p_user_id:user.id,p_listing_id:uuid(body.id,'Listing'),p_action:mode,
        p_business_name:mode==='edit'?text(body.businessName,2,120,'Business name'):null,
        p_category:mode==='edit'?text(body.category,2,40,'Category'):null,
        p_description:mode==='edit'?text(body.description,20,1600,'Description'):null,
        p_area:mode==='edit'?text(body.area,2,80,'Broad area'):null,
        p_price_note:mode==='edit'&&body.priceNote?text(body.priceNote,1,160,'Price guide'):null,
      });
      if (error) throw new HttpError(error.code==='42501'?403:error.code==='P0002'?404:409,'This listing could not be changed. Only your active listing can be edited or withdrawn.');
      return jsonResponse({data,message:mode==='withdraw'?'Your listing has been withdrawn.':'Your changes were sent for review.'},200,req);
    }

    if (action === 'create_service_inquiry') {
      await requireAdultVerified(admin, user.id);
      const listingId = uuid(body.listingId, 'Service listing');
      const message = text(body.message, 8, 2000, 'Message');
      const { data, error } = await caller.rpc('create_service_inquiry', { p_user_id: user.id, p_listing_id: listingId, p_message: message });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'The inquiry could not be sent. The listing may be unavailable or contact may be blocked.');
      return jsonResponse({ data, message: 'Your message was sent privately. Keep communication in the app and do not share passwords or payment codes.' }, 201, req);
    }

    if (action === 'get_my_service_inquiries') {
      const { data: inquiries, error: inquiryError } = await caller.from('service_inquiries').select('id,listing_id,requester_id,provider_id,subject,status,created_at,updated_at').or(`requester_id.eq.${user.id},provider_id.eq.${user.id}`).order('updated_at',{ascending:false}).limit(100);
      if (inquiryError) throw new Error('Your service messages could not be loaded.');
      const ids = (inquiries ?? []).map((row: {id:string}) => row.id);
      let messages: any[] = [];
      if (ids.length) {
        const { data, error } = await caller.from('service_messages').select('id,inquiry_id,sender_id,body,created_at').in('inquiry_id',ids).order('created_at',{ascending:false}).limit(1000);
        if (error) throw new Error('Your service messages could not be loaded.');
        messages = (data ?? []).reverse();
      }
      const listingIds = [...new Set((inquiries ?? []).map((row: {listing_id:string}) => row.listing_id))];
      let listings: any[] = [];
      if (listingIds.length) { const result = await caller.from('service_listings').select('id,business_name').in('id',listingIds); if (result.error) throw new Error('Service details could not be loaded.'); listings = result.data ?? []; }
      const { data: reviews, error: reviewsError } = await caller.from('service_reviews').select('interaction_ref').eq('reviewer_id',user.id);
      if (reviewsError) throw new Error('Your service review status could not be loaded.');
      const reviewedInquiries = new Set((reviews ?? []).map((r: {interaction_ref:string}) => r.interaction_ref));
      return jsonResponse({ data: (inquiries ?? []).map((row: any) => ({ ...row, has_review: reviewedInquiries.has(row.id), listing_name: listings.find((l: any) => l.id === row.listing_id)?.business_name ?? 'Service listing', messages: messages.filter((m: any) => m.inquiry_id === row.id) })) }, 200, req);
    }

    if (action === 'send_service_message') {
      await requireAdultVerified(admin, user.id);
      const inquiryId = uuid(body.inquiryId, 'Inquiry');
      const message = text(body.message, 1, 2000, 'Message');
      const { data, error } = await caller.rpc('send_service_message', { p_user_id: user.id, p_inquiry_id: inquiryId, p_message: message });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'Your message could not be sent. The conversation may be closed.');
      return jsonResponse({ data }, 201, req);
    }

    if (action === 'update_service_inquiry_status') {
      await requireAdultVerified(admin, user.id);
      const inquiryId = uuid(body.inquiryId, 'Inquiry');
      const status = text(body.status, 4, 10, 'Status');
      const { data, error } = await caller.rpc('update_service_inquiry_status', { p_user_id: user.id, p_inquiry_id: inquiryId, p_status: status });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'This conversation status cannot be changed that way.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'submit_service_review') {
      await requireAdultVerified(admin, user.id);
      const listingId = uuid(body.listingId, 'Listing');
      const inquiryId = uuid(body.inquiryId, 'Completed inquiry');
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Choose a rating from 1 to 5.');
      const reviewText = text(body.reviewText, 8, 800, 'Review');
      const { data, error } = await caller.rpc('submit_service_review', { p_user_id: user.id, p_listing_id: listingId, p_inquiry_id: inquiryId, p_rating: rating, p_review_text: reviewText });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'A review can only be submitted for a completed inquiry, and only once per interaction.');
      return jsonResponse({ data, message: 'Your review was sent for moderation. It will appear publicly only after approval.' }, 201, req);
    }

    if (action === 'review_service_review') {
      const reviewId = uuid(body.reviewId, 'Review');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 500, 'Reason');
      const { data, error } = await caller.rpc('review_service_review', { p_actor_id: user.id, p_review_id: reviewId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The review decision could not be completed.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'review_service_listing') {
      if (!(await hasRole(admin, user.id, ['moderator','admin']))) throw new HttpError(403, 'A moderator must review service listings.');
      const id = uuid(body.id, 'Listing');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 500, 'Review reason');
      if (!['approve','reject','suspend'].includes(decision)) throw new HttpError(400, 'Choose approve, reject or suspend.');
      const status = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'suspended';
      const allowedCurrent = decision === 'suspend' ? ['approved'] : ['pending'];
      const { data, error } = await caller.from('service_listings').update({ status, review_reason: reason, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq('id', id).in('status', allowedCurrent).neq('owner_id', user.id).select('id,status').maybeSingle();
      if (error || !data) throw new HttpError(409, 'This listing is no longer waiting for review, or you cannot review your own listing.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_community') {
      if (!(await hasRole(admin, user.id, ['community_moderator','admin']))) throw new HttpError(403, 'Only an approved community moderator can create a community.');
      const name = text(body.name, 3, 100, 'Community name');
      const slug = text(body.slug, 3, 80, 'Community address').toLowerCase();
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new HttpError(400, 'Use lowercase letters, numbers and single hyphens for the community address.');
      const description = text(body.description, 20, 800, 'Description');
      const rules = text(body.rules, 20, 2400, 'Community rules');
      const category = text(body.category, 2, 80, 'Category');
      const { data, error } = await caller.from('communities').insert({ slug, name, description, rules, category_key: category, created_by: user.id, status: 'draft' }).select('id,status').single();
      if (error) throw new HttpError(409, 'The community could not be created. The address may already be in use.');
      return jsonResponse({ data, message: 'Community saved as a draft. It needs a separate moderation review before members can join.' }, 201, req);
    }

    if (action === 'publish_community') {
      if (!(await hasRole(admin, user.id, ['community_moderator','admin']))) throw new HttpError(403, 'Only an approved community moderator can publish a community.');
      const id = uuid(body.id, 'Community');
      const { data: draft, error: draftError } = await caller.from('communities').select('id,created_by').eq('id', id).eq('status','draft').maybeSingle();
      if (draftError || !draft || draft.created_by === user.id) throw new HttpError(409, 'Only another moderator can publish this draft community.');
      const { data, error } = await caller.from('communities').update({ status: 'published' }).eq('id', id).eq('status','draft').select('id,status').maybeSingle();
      if (error || !data) throw new HttpError(409, 'Only a draft community can be published.');
      await audit(admin, user.id, 'community_published', 'community', id);
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_my_community_occupation_access') {
      const { data: kyc, error: kycError } = await caller.from('kyc_applications')
        .select('id,category,occupation,status,reviewed_at,created_at')
        .eq('user_id', user.id).eq('status','approved').in('category',['artisan','trader'])
        .order('reviewed_at',{ascending:false}).order('created_at',{ascending:false}).limit(1).maybeSingle();
      if (kycError) throw new Error('Your trade verification could not be checked.');
      const { data: requests, error: requestError } = await caller.from('community_occupation_requests')
        .select('id,community_id,community_name,category_key,verified_occupation,verified_category,status,review_reason,applicant_note,created_at')
        .eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);
      if (requestError) throw new Error('Your group requests could not be loaded.');
      return jsonResponse({data:{eligible:Boolean(kyc),occupation:kyc?.occupation ?? null,category:kyc?.category ?? null,requests:requests ?? []}},200,req);
    }

    if (action === 'request_community_occupation_access') {
      const communityId = uuid(body.communityId,'Community');
      const note = body.note == null || body.note === '' ? null : text(body.note,1,1000,'Work details');
      const { data, error } = await caller.rpc('request_community_occupation_access', {
        p_user_id:user.id,p_community_id:communityId,p_note:note,
      });
      if (error) throw new HttpError(error.code==='42501'?403:409,'Complete account verification and have your work approved before requesting access to this group.');
      return jsonResponse({data,message:data?.status==='approved'?'Your access is already approved.':'Your request has been sent to the group moderators.'},200,req);
    }

    if (action === 'review_community_occupation_request') {
      const requestId = uuid(body.requestId,'Group access request');
      const decision = text(body.decision,4,7,'Decision');
      const reason = text(body.reason,5,1000,'Reason');
      const { data, error } = await caller.rpc('review_community_occupation_request', {
        p_actor_id:user.id,p_request_id:requestId,p_decision:decision,p_reason:reason,
      });
      if (error) throw new HttpError(error.code==='42501'?403:409,'This group access request could not be reviewed. Check the member verification and request status.');
      return jsonResponse({data,message:decision==='approve'?'Group access approved.':'Request declined with a reason.'},200,req);
    }

    if (action === 'join_community' || action === 'leave_community') {
      const communityId = uuid(body.communityId, 'Community');
      const { data, error } = await caller.rpc('set_community_membership', {
        p_user_id: user.id, p_community_id: communityId, p_join: action === 'join_community',
      });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'Membership could not be changed. Check account eligibility and community restrictions.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'moderate_community_post') {
      const postId = uuid(body.postId, 'Post');
      const decision = text(body.decision, 4, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Reason');
      const { data, error } = await caller.rpc('moderate_community_post', { p_actor_id: user.id, p_post_id: postId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The post could not be moderated. Check your permissions and the current status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'moderate_community_member') {
      const communityId = uuid(body.communityId, 'Community');
      const memberId = uuid(body.memberId, 'Member');
      const status = text(body.status, 5, 10, 'Membership status');
      const reason = text(body.reason, 5, 1000, 'Reason');
      const { data, error } = await caller.rpc('moderate_community_member', { p_actor_id: user.id, p_community_id: communityId, p_member_id: memberId, p_status: status, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The member status could not be changed.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_community_post') {
      await requireAdultVerified(admin, user.id);
      const communityId = uuid(body.communityId, 'Community');
      const postBody = text(body.body, 1, 2400, 'Post');
      const { data, error } = await caller.rpc('create_community_post', { p_user_id: user.id, p_community_id: communityId, p_body: postBody });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0001' ? 429 : 409, 'The post could not be published. Check membership, account restrictions and the hourly posting limit.');
      return jsonResponse({ data }, 201, req);
    }

    if (action === 'submit_news') {
      await requireAdultVerified(admin, user.id);
      const { data: reporter } = await caller.from('news_reporter_applications').select('status').eq('user_id', user.id).maybeSingle();
      if (reporter?.status !== 'approved') throw new HttpError(403, 'Only approved news reporters can submit stories for review.');
      const title = text(body.title, 8, 180, 'Headline');
      const story = text(body.body, 40, 8000, 'Story');
      const category = text(body.category, 2, 80, 'Category');
      const sourceUrl = body.sourceUrl == null || body.sourceUrl === '' ? null : safeHttpsUrl(body.sourceUrl, 'Source link');
      if (!newsCategories.has(category)) throw new HttpError(400, 'Choose a listed news category.');
      const { data, error } = await caller.rpc('messaging_action',{p_user:user.id,p_action:'submit_news_photo',p_data:{title,body:story,category,sourceUrl,id:body.photoId?uuid(body.photoId,'Photo'):null}});
      if (error) throw new HttpError(error.message?.includes('rate_limited')?429:error.code==='42501'?403:409,'Your story could not be submitted. Check your photo and daily submission limit.');
      return jsonResponse({ data, message: 'Your story is private until an editor reviews it.' }, 201, req);
    }

    if (action === 'resubmit_news_submission') {
      await requireAdultVerified(admin,user.id);
      const id=uuid(body.id,'Submission');
      const title=text(body.title,8,180,'Headline');
      const story=text(body.body,40,8000,'Story');
      const category=text(body.category,2,80,'Category');
      const sourceUrl=body.sourceUrl==null||body.sourceUrl===''?null:safeHttpsUrl(body.sourceUrl,'Source link');
      if(!newsCategories.has(category))throw new HttpError(400,'Choose a listed news category.');
      const {data,error}=await caller.rpc('resubmit_news_submission',{p_user_id:user.id,p_submission_id:id,p_title:title,p_body:story,p_category:category,p_source_url:sourceUrl});
      if(error)throw new HttpError(error.code==='42501'?403:error.code==='P0002'?404:409,error.message?.includes('reporter_approval_required')?'Only approved news reporters can resubmit stories.':'This submission cannot be revised now. Only your submission awaiting changes can be resubmitted.');
      return jsonResponse({data,message:'Your revised story has been sent back to the editor.'},200,req);
    }

    if (action === 'review_news_submission') {
      const id = uuid(body.id, 'Submission');
      const decision = text(body.decision, 5, 12, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      const { data, error } = await caller.rpc('review_news_submission', { p_actor_id: user.id, p_submission_id: id, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The editorial decision could not be completed. Check your role and the submission status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'revise_news_article') {
      const id = uuid(body.id, 'Article');
      const revisionType = text(body.revisionType, 8, 10, 'Revision type');
      const reason = text(body.reason, 8, 1000, 'Reason');
      const title = body.title == null ? null : text(body.title, 8, 180, 'Corrected headline');
      const story = body.body == null ? null : text(body.body, 40, 8000, 'Corrected story');
      const { data, error } = await caller.rpc('revise_news_article', { p_actor_id: user.id, p_article_id: id, p_revision_type: revisionType, p_reason: reason, p_title: title, p_body: story });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The correction could not be saved. Check your editor role and the article status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_campaign') {
      await requireAdultVerified(admin, user.id);
      const title = text(body.title, 8, 140, 'Campaign title');
      const description = text(body.description, 30, 3000, 'Campaign description');
      const campaignType = text(body.campaignType, 5, 20, 'Campaign type');
      const eligibility = text(body.eligibility, 10, 1000, 'Eligibility');
      const evidenceInstructions = text(body.evidenceInstructions, 10, 1200, 'Evidence instructions');
      const rewardNaira = Number(body.rewardNaira);
      const budgetNaira = Number(body.budgetNaira);
      const maxParticipants = Number(body.maxParticipants);
      const endsAt = new Date(String(body.endsAt));
      if (!campaignTypes.has(campaignType)) throw new HttpError(400, 'Choose a valid campaign type.');
      if (!Number.isSafeInteger(Math.round(rewardNaira * 100)) || rewardNaira <= 0 || !Number.isSafeInteger(Math.round(budgetNaira * 100)) || budgetNaira < rewardNaira || budgetNaira > 1_000_000_000_000) throw new HttpError(400, 'Enter a valid reward and campaign budget.');
      if (!Number.isInteger(maxParticipants) || maxParticipants < 1 || maxParticipants > 100000 || budgetNaira * 100 < rewardNaira * 100 * maxParticipants) throw new HttpError(400, 'The budget must cover every available reward slot.');
      if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() < Date.now() + 60 * 60 * 1000) throw new HttpError(400, 'The campaign deadline must be at least one hour from now.');
      const { data, error } = await caller.from('earning_campaigns').insert({ sponsor_id: user.id, title, description, campaign_type: campaignType, eligibility, evidence_instructions: evidenceInstructions, reward_kobo: Math.round(rewardNaira * 100), max_participants: maxParticipants, budget_kobo: Math.round(budgetNaira * 100), ends_at: endsAt.toISOString(), status: 'draft', funding_status: 'unverified' }).select('id,status,funding_status').single();
      if (error) throw new Error('The campaign draft could not be saved.');
      return jsonResponse({ data, message: 'Campaign saved as a draft. It cannot accept participants until funding is independently confirmed and the campaign is approved.' }, 201, req);
    }

    if (action === 'review_earning_campaign') {
      const campaignId = uuid(body.campaignId, 'Campaign');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      const { data, error } = await caller.rpc('review_earning_campaign', { p_actor_id: user.id, p_campaign_id: campaignId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The campaign review could not be completed. Check reviewer access, funding and campaign status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_student_verification') {
      const { data: profile, error: profileError } = await caller.from('profiles').select('account_type').eq('id', user.id).maybeSingle();
      if (profileError) throw new Error('Student account status could not be loaded.');
      if (!profile || profile.account_type !== 'student') return jsonResponse({ data: null }, 200, req);
      const { data: application, error } = await caller.from('student_verifications').select('id,date_of_birth,course,academic_level,campus_name,guardian_consent_at,status,submitted_at,reviewed_at,decision_reason,retain_until,created_at').eq('user_id', user.id).maybeSingle();
      if (error) throw new Error('Student verification could not be loaded.');
      if (!application) return jsonResponse({ data: null }, 200, req);
      const { data: documents, error: documentsError } = await caller.from('student_verification_documents').select('id,kind,received_at,purged_at').eq('application_id', application.id).eq('active', true);
      if (documentsError) throw new Error('Student verification documents could not be loaded.');
      return jsonResponse({ data: { ...application, documents: documents ?? [] } }, 200, req);
    }

    if (action === 'start_student_verification') {
      const dob = text(body.dateOfBirth, 10, 10, 'Date of birth');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new HttpError(400, 'Enter a valid date of birth.');
      const course = text(body.course, 2, 160, 'Course');
      const level = text(body.level, 5, 20, 'Academic level');
      if (!['certificate','diploma','undergraduate','postgraduate','other'].includes(level)) throw new HttpError(400, 'Choose a listed academic level.');
      const campus = body.campus == null || body.campus === '' ? null : text(body.campus, 2, 160, 'Campus');
      const { data, error } = await caller.rpc('start_student_verification', { p_user_id:user.id,p_dob:dob,p_course:course,p_level:level,p_campus:campus,p_consent:body.consent===true });
      if (error) throw new HttpError(error.code==='42501'?403:error.code==='22023'?400:409, 'Student verification could not be started. Under-18 accounts require guardian consent.');
      return jsonResponse({ data: { id: data } }, 201, req);
    }

    if (action === 'reserve_student_verification_document') {
      await consumeLimit(admin, `user:${user.id}`, 'media:reserve');
      await consumeLimit(admin, `user:${user.id}`, 'media:day');
      const applicationId = uuid(body.applicationId, 'Student verification');
      const kind = text(body.kind, 8, 20, 'Document type');
      if (!['student_id','school_evidence','portrait'].includes(kind)) throw new HttpError(400, 'Choose a listed student document.');
      const mime = text(body.mimeType, 9, 20, 'Image type');
      const size = Number(body.size);
      if (!['image/jpeg','image/png','image/webp'].includes(mime) || !Number.isInteger(size) || size < 1 || size > 4194304) throw new HttpError(400, 'Use a JPEG, PNG or WebP image up to 4 MB.');
      const { data: doc, error } = await caller.rpc('reserve_student_verification_document', { p_user_id:user.id,p_application_id:applicationId,p_kind:kind,p_mime:mime,p_size:size });
      if (error) throw new HttpError(error.code==='42501'?403:409, 'Student document could not be reserved. Confirm the draft application and document type.');
      const { data: signed, error: signedError } = await admin.storage.from('verification-private').createSignedUploadUrl(doc.path, { upsert:false });
      if (signedError) throw new HttpError(503, 'Private student upload could not be prepared.');
      return jsonResponse({ data:{ documentId:doc.id,path:doc.path,token:signed.token } }, 200, req);
    }

    if (action === 'complete_student_verification_document') {
      await consumeLimit(admin, `user:${user.id}`, 'media:complete');
      const documentId = uuid(body.documentId, 'Document');
      const { data: doc, error } = await caller.from('student_verification_documents').select('id,object_path,mime_type,size_bytes,application_id,active').eq('id',documentId).maybeSingle();
      if (error || !doc?.active) throw new HttpError(404, 'Student document unavailable.');
      const { data: application, error: appError } = await caller.from('student_verifications').select('user_id,status,retain_until').eq('id',doc.application_id).maybeSingle();
      if (appError || application?.user_id!==user.id || application.status!== 'draft' || Date.parse(application.retain_until)<=Date.now()) throw new HttpError(403, 'This student draft cannot be changed.');
      const file = await admin.storage.from('verification-private').download(doc.object_path);
      if (file.error || !file.data) throw new HttpError(409, 'Upload the student document before continuing.');
      const bytes = new Uint8Array(await file.data.arrayBuffer());
      if (bytes.length!==doc.size_bytes || !validStudentImage(bytes,doc.mime_type)) {
        await admin.storage.from('verification-private').remove([doc.object_path]);
        throw new HttpError(400, 'The upload is not a supported image or its size changed.');
      }
      const { error: completeError } = await caller.rpc('complete_student_verification_document', { p_user_id:user.id,p_document_id:documentId });
      if (completeError) throw new HttpError(409, 'The student document could not be completed.');
      return jsonResponse({ data:{received:true} }, 200, req);
    }

    if (action === 'submit_student_verification' || action === 'withdraw_student_verification') {
      const applicationId = uuid(body.applicationId, 'Student verification');
      const rpcName = action==='submit_student_verification'?'submit_student_verification':'withdraw_student_verification';
      const { error } = await caller.rpc(rpcName, { p_user_id:user.id,p_application_id:applicationId });
      if (error) throw new HttpError(error.code==='42501'?403:error.code==='22023'?400:409, 'Student verification could not be updated. Check the draft, evidence and application status.');
      return jsonResponse({ data:{saved:true} }, 200, req);
    }

    if (action === 'get_student_verification_queue') {
      requireStudentReviewerAccess(roles, aal);
      const { data: applications, error } = await caller.from('student_verifications').select('id,user_id,course,academic_level,campus_name,status,submitted_at,decision_reason,retain_until,date_of_birth,guardian_consent_at').in('status',['submitted','under_review','approved']).order('submitted_at',{ascending:true}).limit(50);
      if (error) throw new Error('Student verification queue unavailable.');
      const result=[];
      for (const application of applications ?? []) {
        const { data: documents, error: documentsError } = await caller.from('student_verification_documents').select('id,kind,received_at,purged_at').eq('application_id',application.id).eq('active',true);
        if (documentsError) throw new Error('Student documents unavailable.');
        result.push({...application,documents:documents ?? []});
      }
      return jsonResponse({ data:result }, 200, req);
    }

    if (action === 'read_student_verification_document') {
      requireStudentReviewerAccess(roles, aal);
      const documentId = uuid(body.documentId, 'Document');
      const reason = text(body.reason,10,240,'Access reason');
      const { data: doc, error } = await caller.from('student_verification_documents').select('object_path,application_id,active,received_at,purged_at').eq('id',documentId).maybeSingle();
      if (error || !doc?.active || !doc.received_at || doc.purged_at) throw new HttpError(404, 'Student document unavailable.');
      const { data: application, error: appError } = await caller.from('student_verifications').select('user_id,status,retain_until').eq('id',doc.application_id).maybeSingle();
      if (appError || !application || application.user_id===user.id || !['submitted','under_review','approved'].includes(application.status) || Date.parse(application.retain_until)<=Date.now()) throw new HttpError(403, 'Student document access is unavailable or expired.');
      await audit(admin,user.id,'student_verification_document_accessed','student_verification_document',documentId,{reason});
      const signed = await admin.storage.from('verification-private').createSignedUrl(doc.object_path,60);
      if (signed.error) throw new Error('Private student document preview unavailable.');
      return jsonResponse({ data:{url:signed.data.signedUrl,expiresIn:60} }, 200, req);
    }

    if (action === 'review_student_verification') {
      requireStudentReviewerAccess(roles, aal);
      const applicationId = uuid(body.applicationId, 'Student verification');
      const decision = text(body.decision, 8, 20, 'Decision');
      const reason = text(body.reason,10,1000,'Decision reason');
      const reference = body.reference ? text(body.reference,8,240,'Independent reference') : '';
      if (decision==='approved' && reference.length===0) throw new HttpError(400, 'Academic approval requires an independent review reference.');
      const { error } = await caller.rpc('review_student_verification',{p_actor_id:user.id,p_application_id:applicationId,p_decision:decision,p_reason:reason,p_reference:reference||null});
      if (error) throw new HttpError(error.code==='42501'?403:409, 'Student verification could not be reviewed. Independent reference and reviewer access are required.');
      return jsonResponse({data:{saved:true}},200,req);
    }

    if (action === 'get_my_age_status') {
      const { data, error } = await caller.from('profiles').select('adult_verified_at,account_type').eq('id',user.id).maybeSingle();
      if (error || !data) throw new Error('Age-verification status could not be loaded.');
      let ageStatus: 'adult'|'minor'|'unverified'='unverified';
      let studentVerified=false;
      if (data.account_type==='student') {
        const { data: student } = await caller.from('student_verifications').select('date_of_birth,status').eq('user_id',user.id).maybeSingle();
        if (student?.date_of_birth) {
          const dob=new Date(`${student.date_of_birth}T00:00:00Z`);
          const cutoff=new Date();cutoff.setUTCFullYear(cutoff.getUTCFullYear()-18);
          ageStatus=dob<=cutoff?'adult':'minor';
        }
        studentVerified=student?.status==='approved';
      } else if (data.adult_verified_at) ageStatus='adult';
      return jsonResponse({ data: { adultVerified: Boolean(data.adult_verified_at), accountType:data.account_type, ageStatus, studentVerified, sellingAllowed:Boolean(data.adult_verified_at) } }, 200, req);
    }

    if (action === 'apply_campaign') {
      const campaignId = uuid(body.campaignId, 'Campaign');
      await requireAdultVerified(admin, user.id);
      const { data, error } = await caller.rpc('apply_to_campaign', { p_user_id: user.id, p_campaign_id: campaignId, p_over_18: true });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '23505' ? 409 : 409, 'You could not apply. The campaign may be full, closed, unfunded, or already applied to.');
      return jsonResponse({ data }, 201, req);
    }

    if (action === 'submit_campaign_evidence') {
      await requireAdultVerified(admin, user.id);
      const applicationId = uuid(body.applicationId, 'Application');
      const evidenceText = body.evidenceText == null || body.evidenceText === '' ? null : text(body.evidenceText, 1, 3000, 'Evidence details');
      const evidenceUrl = body.evidenceUrl == null || body.evidenceUrl === '' ? null : safeHttpsUrl(body.evidenceUrl, 'Evidence link');
      const { data, error } = await caller.rpc('submit_campaign_evidence', { p_user_id: user.id, p_application_id: applicationId, p_evidence_text: evidenceText, p_evidence_url: evidenceUrl });
      if (error) throw new HttpError(error.code === 'P0002' ? 404 : 409, 'The evidence could not be submitted. Check your application status and try again.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'submit_campaign_appeal') {
      await requireAdultVerified(admin, user.id);
      const applicationId = uuid(body.applicationId, 'Application');
      const reason = text(body.reason, 20, 1600, 'Appeal reason');
      const { data, error } = await caller.rpc('submit_campaign_appeal', { p_user_id: user.id, p_application_id: applicationId, p_reason: reason });
      if (error) throw new HttpError(error.code === 'P0002' ? 404 : 409, 'This decision cannot be appealed, the appeal window may have closed, or an appeal already exists.');
      return jsonResponse({ data, message: 'Your appeal has been sent for an independent review.' }, 201, req);
    }

    if (action === 'review_campaign_appeal') {
      const appealId = uuid(body.appealId, 'Appeal');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Decision reason');
      const { data, error } = await caller.rpc('review_campaign_appeal', { p_actor_id: user.id, p_appeal_id: appealId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The appeal review could not be completed. Check reviewer access and appeal status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'review_campaign_application') {
      const applicationId = uuid(body.applicationId, 'Application');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      const { data, error } = await caller.rpc('review_campaign_application', { p_actor_id: user.id, p_application_id: applicationId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The application review could not be completed. Check reviewer access and application status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'review_campaign_evidence') {
      const applicationId = uuid(body.applicationId, 'Application');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      const { data, error } = await caller.rpc('review_campaign_evidence', { p_actor_id: user.id, p_application_id: applicationId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The evidence review could not be completed. Check the reviewer role and application status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'confirm_campaign_funding') {
      const campaignId = uuid(body.campaignId, 'Campaign');
      const fundedNaira = Number(body.fundedNaira);
      const reference = text(body.reference, 8, 240, 'Verified funding reference');
      if (!Number.isSafeInteger(Math.round(fundedNaira * 100)) || fundedNaira <= 0) throw new HttpError(400, 'Funding amount is invalid.');
      const { data, error } = await caller.rpc('confirm_campaign_funding', { p_actor_id: user.id, p_campaign_id: campaignId, p_funded_kobo: Math.round(fundedNaira * 100), p_reference: reference });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'Funding was not confirmed. Check finance access, the exact budget and the reconciliation reference.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_reward_balance') {
      const { data, error } = await caller.rpc('get_reward_balance', { p_user_id: user.id });
      if (error) throw new Error('Your reward balance could not be loaded.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'request_payout') {
      const amountNaira = Number(body.amountNaira);
      const destinationRef = text(body.destinationRef, 8, 240, 'Private payout destination reference');
      if (!Number.isSafeInteger(Math.round(amountNaira * 100)) || amountNaira <= 0) throw new HttpError(400, 'Enter a valid payout amount.');
      await requireAdultVerified(admin, user.id);
      const { data, error } = await caller.rpc('request_reward_payout', { p_user_id: user.id, p_amount_kobo: Math.round(amountNaira * 100), p_destination_ref: destinationRef, p_over_18: true });
      if (error) throw new HttpError(409, 'The payout request could not be made. Check the minimum amount and available approved rewards.');
      return jsonResponse({ data }, 201, req);
    }

    if (action === 'review_payout') {
      const payoutId = uuid(body.payoutId, 'Payout request');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Reason');
      const paymentReference = body.paymentReference == null ? null : text(body.paymentReference, 6, 240, 'Payment reference');
      const { data, error } = await caller.rpc('review_reward_payout', { p_actor_id: user.id, p_payout_id: payoutId, p_decision: decision, p_reason: reason, p_payment_reference: paymentReference });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The payout decision could not be saved. Check finance access and payment status.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_crypto_campaign') {
      if (!(await hasRole(admin, user.id, ['editor','moderator','admin']))) throw new HttpError(403, 'Only approved staff can add crypto campaign links.');
      const title = text(body.title, 8, 140, 'Campaign title');
      const summary = text(body.summary, 20, 1600, 'Summary');
      const officialUrl = safeHttpsUrl(body.officialUrl, 'Official link');
      const officialDomain = new URL(officialUrl).hostname.toLowerCase().replace(/^www\./, '');
      const riskNotes = text(body.riskNotes, 20, 1200, 'Risk notes');
      const expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;
      if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now())) throw new HttpError(400, 'Expiry must be a future date.');
      const { data, error } = await caller.from('crypto_campaigns').insert({ title, summary, official_url: officialUrl, official_domain: officialDomain, risk_notes: riskNotes, created_by: user.id, reviewed_by: user.id, expires_at: expiresAt?.toISOString() ?? null, status: 'draft' }).select('id,status,official_domain').single();
      if (error) throw new Error('The curated campaign could not be saved.');
      return jsonResponse({ data, message: 'Saved as a draft. Review the official source and risks before publishing.' }, 201, req);
    }

    if (action === 'set_crypto_campaign_status') {
      if (!(await hasRole(admin, user.id, ['editor','moderator','admin']))) throw new HttpError(403, 'Only approved staff can publish or retire campaign links.');
      const id = uuid(body.id, 'Campaign');
      const status = text(body.status, 5, 10, 'Status');
      if (!['published','paused','retired'].includes(status)) throw new HttpError(400, 'Choose published, paused or retired.');
      if (status === 'published' && !(await hasRole(admin, user.id, ['moderator','admin']))) throw new HttpError(403, 'A moderator must approve a campaign before it is published.');
      const allowedCurrent = status === 'published' ? ['draft'] : ['draft','published','paused'];
      const { data: draft, error: draftError } = await caller.from('crypto_campaigns').select('id,created_by').eq('id', id).in('status',allowedCurrent).maybeSingle();
      if (draftError || !draft || (status === 'published' && draft.created_by === user.id)) throw new HttpError(409, 'A different staff member must review this draft before publication, or the link is no longer in a valid state.');
      const { data, error } = await caller.from('crypto_campaigns').update({ status, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq('id', id).in('status',allowedCurrent).select('id,status').maybeSingle();
      if (error || !data) throw new HttpError(409, 'The campaign link is no longer in a state that allows this change.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_product_review_queue') {
      const rolesQuery = await caller.from('user_roles').select('role').eq('user_id', user.id);
      if (rolesQuery.error) throw new Error('Staff role check failed.');
      const roles = (rolesQuery.data ?? []).map((row: { role: string }) => row.role as string);
      const isAdmin = roles.includes('admin');
      const queue: Record<string, unknown> = { roles };
      if (isAdmin || roles.includes('moderator')) {
        const result = await caller.from('service_listings').select('id,business_name,category_key,description,broad_area,owner_id,created_at').eq('status','pending').order('created_at').limit(50);
        if (result.error) throw new Error('Service review queue could not be loaded.');
        queue.serviceListings = result.data ?? [];
        const reviews = await caller.from('service_reviews').select('id,listing_id,reviewer_id,rating,review_text,created_at').eq('status','pending').order('created_at').limit(50);
        if (reviews.error) throw new Error('Service review queue could not be loaded.');
        queue.serviceReviews = reviews.data ?? [];
      }
      if (isAdmin || roles.includes('community_moderator')) {
        const result = await caller.from('communities').select('id,slug,name,description,rules,category_key,created_by,created_at').eq('status','draft').order('created_at').limit(50);
        if (result.error) throw new Error('Community review queue could not be loaded.');
        queue.communities = result.data ?? [];
        const posts = await caller.from('community_posts').select('id,community_id,author_id,body,status,created_at').in('status',['published','hidden']).order('created_at',{ascending:false}).limit(50);
        if (posts.error) throw new Error('Community post queue could not be loaded.');
        queue.communityPosts = posts.data ?? [];
        const members = await caller.from('community_memberships').select('community_id,user_id,status,joined_at').in('status',['active','muted','removed','banned']).order('updated_at',{ascending:false}).limit(100);
        if (members.error) throw new Error('Community member queue could not be loaded.');
        queue.communityMembers = members.data ?? [];
        const occupationRequests = await caller.from('community_occupation_requests').select('id,community_id,user_id,community_name,category_key,verified_occupation,verified_category,applicant_note,created_at').eq('status','pending').order('created_at').limit(100);
        if (occupationRequests.error) throw new Error('Trade group access requests could not be loaded.');
        queue.communityOccupationRequests = occupationRequests.data ?? [];
      }
      if (isAdmin || roles.includes('editor')) {
        const result = await caller.from('news_submissions').select('id,author_id,proposed_title,body,source_url,photo_id,category_key,status,created_at').in('status',['submitted','in_review','needs_changes']).order('created_at').limit(50);
        if (result.error) throw new Error('Editorial queue could not be loaded.');
        queue.newsSubmissions = result.data ?? [];
      }
      if (isAdmin || roles.includes('campaign_reviewer') || roles.includes('finance_reviewer')) {
        const campaignResult = await caller.from('earning_campaigns').select('id,sponsor_id,title,description,reward_kobo,max_participants,budget_kobo,funded_kobo,funding_status,status,ends_at,created_at').in('status',['draft','pending_review','paused']).order('created_at').limit(50);
        if (campaignResult.error) throw new Error('Campaign review queue could not be loaded.');
        queue.campaigns = campaignResult.data ?? [];
        if (isAdmin || roles.includes('campaign_reviewer')) {
          const [applicationResult, appealResult] = await Promise.all([
            caller.from('campaign_applications').select('id,campaign_id,user_id,status,evidence_text,evidence_url,review_reason,applied_at').in('status',['applied','submitted']).order('applied_at').limit(100),
            caller.from('campaign_appeals').select('id,application_id,user_id,appeal_stage,reason,created_at').eq('status','pending').order('created_at').limit(50),
          ]);
          if (applicationResult.error || appealResult.error) throw new Error('Campaign review queue could not be loaded.');
          queue.applications = applicationResult.data ?? []; queue.appeals = appealResult.data ?? [];
        }
      }
      if (isAdmin || roles.includes('moderator')) {
        const result = await caller.from('crypto_campaigns').select('id,title,summary,official_url,official_domain,risk_notes,created_by,expires_at,created_at').eq('status','draft').order('created_at').limit(50);
        if (result.error) throw new Error('Crypto link review queue could not be loaded.');
        queue.cryptoCampaigns = result.data ?? [];
      }
      if (isAdmin || roles.includes('finance_reviewer')) {
        const result = await caller.from('payout_requests').select('id,user_id,amount_kobo,status,review_reason,created_at').in('status',['requested','under_review','approved']).order('created_at').limit(100);
        if (result.error) throw new Error('Payout review queue could not be loaded.');
        queue.payoutRequests = result.data ?? [];
      }
      return jsonResponse({ data: queue }, 200, req);
    }

    if (action === 'get_my_blocked_users') {
      const { data, error } = await caller.from('user_blocks').select('blocked_id,created_at').eq('blocker_id', user.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw new Error('Blocked accounts could not be loaded.');
      const rows = data ?? [];
      const ids = Array.from(new Set(rows.map((row: any) => row.blocked_id).filter((id: unknown): id is string => typeof id === 'string')));
      const profiles = ids.length ? await admin.from('profiles').select('id,display_name,avatar_url,photo_object_path').in('id', ids) : { data: [], error: null };
      if (profiles.error) throw new Error('Blocked accounts could not be loaded.');
      const directory = new Map<string, { display_name: string; avatar_url: string | null }>();
      for (const profile of (profiles.data ?? [])) {
        const name = typeof profile.display_name === 'string' ? profile.display_name.trim() : '';
        let avatarUrl: string | null = null;
        try {
          if (profile.avatar_url) {
            const signed = await admin.storage.from('profile-photos').createSignedUrl(profile.avatar_url, 120);
            if (!signed.error && signed.data?.signedUrl) avatarUrl = signed.data.signedUrl;
          } else if (profile.photo_object_path) {
            const signed = await admin.storage.from('app-photos').createSignedUrl(profile.photo_object_path, 120);
            if (!signed.error && signed.data?.signedUrl) avatarUrl = signed.data.signedUrl;
          }
        } catch { /* Avatar enrichment is optional. */ }
        directory.set(profile.id, { display_name: name || 'Project Goke member', avatar_url: avatarUrl });
      }
      return jsonResponse({ data: rows.map((row: any) => ({
        ...row,
        display_name: directory.get(row.blocked_id)?.display_name ?? 'Project Goke member',
        avatar_url: directory.get(row.blocked_id)?.avatar_url ?? null,
      })) }, 200, req);
    }

    if (action === 'unblock_user') {
      const blockedId = uuid(body.userId, 'User');
      const { error } = await caller.from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', blockedId);
      if (error) throw new Error('This account could not be unblocked.');
      await audit(admin, user.id, 'user_unblocked', 'user', blockedId);
      return jsonResponse({ data: { blocked: false } }, 200, req);
    }

    if (action === 'report_profile') {
      const targetId = uuid(body.userId, 'Profile');
      if (targetId === user.id) throw new HttpError(400, 'You cannot report your own profile.');
      const reason = text(body.reasonCode ?? '', 2, 30, 'Reason');
      const reportReasons = new Set(['spam', 'harassment', 'impersonation', 'privacy', 'scam', 'safety', 'misleading_terms', 'misleading', 'inappropriate', 'other']);
      if (!reportReasons.has(reason)) throw new HttpError(400, 'Choose a reason for the report.');
      const details = body.details == null ? '' : text(body.details, 0, 2000, 'Report details');
      const target = await admin.from('profiles').select('id').eq('id', targetId).maybeSingle();
      if (target.error || !target.data) throw new HttpError(404, 'This profile is unavailable.');
      await audit(admin, user.id, 'profile_report_submitted', 'user', targetId, { reason_code: reason, ...(details ? { details } : {}) });
      return jsonResponse({ data: { saved: true }, message: 'Thanks. Your report has been sent to the review team.' }, 200, req);
    }

    if (action === 'block_user_from_post') {
      const postId = uuid(body.postId, 'Post');
      const { data: post, error: postError } = await caller.from('community_posts').select('id,author_id,community_id,status').eq('id',postId).eq('status','published').maybeSingle();
      if (postError || !post) throw new HttpError(404, 'This post is no longer available.');
      const { data: membership, error: membershipError } = await caller.from('community_memberships').select('status').eq('community_id',post.community_id).eq('user_id',user.id).maybeSingle();
      if (membershipError || membership?.status !== 'active') throw new HttpError(403, 'Join the community before managing its posts.');
      if (post.author_id === user.id) throw new HttpError(400, 'You cannot block your own account.');
      const { error } = await caller.from('user_blocks').upsert({ blocker_id: user.id, blocked_id: post.author_id }, { onConflict: 'blocker_id,blocked_id' });
      if (error) throw new Error('This account could not be blocked.');
      await audit(admin, user.id, 'user_blocked', 'user', post.author_id, { source_post_id: postId });
      return jsonResponse({ data: { blocked: true } }, 201, req);
    }

    if (action === 'block_user') {
      const blockedId = uuid(body.userId, 'User');
      if (blockedId === user.id) throw new HttpError(400, 'You cannot block your own account.');
      const { error } = await caller.from('user_blocks').upsert({ blocker_id: user.id, blocked_id: blockedId }, { onConflict: 'blocker_id,blocked_id' });
      if (error) throw new Error('This account could not be blocked.');
      await audit(admin, user.id, 'user_blocked', 'user', blockedId);
      return jsonResponse({ data: { blocked: true } }, 201, req);
    }


    if (action === 'create_social_post') {
      await requireAdultVerified(admin, user.id);
      const bodyText = text(body.body ?? '', 0, 2400, 'Post');
      const mediaId = body.mediaId == null ? null : uuid(body.mediaId, 'Photo');
      if (!bodyText && !mediaId) throw new HttpError(400, 'Write an update or attach a photo.');
      const { data, error } = await caller.rpc('create_social_post', { p_user_id: user.id, p_body: bodyText, p_media_id: mediaId });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0001' ? 429 : 409, 'Your post could not be published. Check account status and try again.');
      return jsonResponse({ data, message: 'Your post is now published.' }, 201, req);
    }

    if (action === 'set_social_post_like') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      if (typeof body.liked !== 'boolean') throw new HttpError(400, 'Choose whether to like this post.');
      const { data, error } = await caller.rpc('set_social_post_like_notify', { p_user_id: user.id, p_post_id: postId, p_liked: body.liked });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'This post cannot be liked right now.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_social_comment') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      const commentBody = text(body.body, 1, 1000, 'Comment');
      const parentId = body.parentId == null || body.parentId === '' ? null : uuid(body.parentId, 'Reply');
      const { data, error } = await caller.rpc('create_social_comment', { p_user_id: user.id, p_post_id: postId, p_body: commentBody, p_parent_id: parentId });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0001' ? 429 : error.code === '22023' ? 400 : 409, 'Your comment could not be published.');
      return jsonResponse({ data, message: 'Your comment was added.' }, 201, req);
    }

    if (action === 'set_social_post_save') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      if (typeof body.saved !== 'boolean') throw new HttpError(400, 'Choose whether to save this post.');
      const { data, error } = await caller.rpc('set_social_post_save', { p_user_id: user.id, p_post_id: postId, p_saved: body.saved });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'This post cannot be saved right now.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'set_social_post_hide') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      if (typeof body.hidden !== 'boolean') throw new HttpError(400, 'Choose whether to hide this post.');
      const { data, error } = await caller.rpc('set_social_post_hide', { p_user_id: user.id, p_post_id: postId, p_hidden: body.hidden });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'This post cannot be hidden right now.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'set_social_author_mute') {
      await requireAdultVerified(admin, user.id);
      const targetId = uuid(body.userId, 'Profile');
      if (typeof body.muted !== 'boolean') throw new HttpError(400, 'Choose whether to mute this account.');
      const { data, error } = await caller.rpc('set_social_author_mute', { p_user_id: user.id, p_author_id: targetId, p_muted: body.muted });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : error.code === 'P0002' ? 404 : 409, 'This account cannot be muted right now.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'update_social_post') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      const postBody = text(body.body ?? '', 0, 2400, 'Post');
      const { data, error } = await caller.rpc('update_social_post', { p_user_id: user.id, p_post_id: postId, p_body: postBody });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : error.code === 'P0002' ? 404 : 409, 'Your post could not be updated.');
      return jsonResponse({ data, message: 'Your post has been updated.' }, 200, req);
    }

    if (action === 'delete_social_post') {
      await requireAdultVerified(admin, user.id);
      const postId = uuid(body.postId, 'Post');
      const { data, error } = await caller.rpc('delete_social_post', { p_user_id: user.id, p_post_id: postId });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'Your post could not be deleted.');
      return jsonResponse({ data, message: 'Your post has been deleted.' }, 200, req);
    }

    if (action === 'get_feed_ads') {
      const surface = text(body.surface, 3, 12, 'Ad placement');
      if (!['discover', 'news', 'markets', 'sponsor'].includes(surface)) throw new HttpError(400, 'That ad placement is not available.');
      const limit = body.limit == null ? 5 : Number(body.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new HttpError(400, 'Choose a valid ad limit.');
      const { data, error } = await caller.rpc('read_feed_ads', { p_user_id: user.id, p_surface: surface, p_limit: limit });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : error.code === 'P0002' ? 404 : 409, 'Sponsored placements could not be loaded.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'set_user_follow') {
      await requireAdultVerified(admin, user.id);
      const targetId = uuid(body.userId, 'Profile');
      if (typeof body.following !== 'boolean') throw new HttpError(400, 'Choose whether to follow this account.');
      const { data, error } = await caller.rpc('set_user_follow', { p_user_id: user.id, p_target_id: targetId, p_following: body.following });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'This account cannot be followed.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'search_users') {
      const query = text(body.query, 2, 80, 'Search');
      const limit = body.limit == null ? 20 : Number(body.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new HttpError(400, 'Choose a valid result limit.');
      // The JWT-scoped client forwards the caller's token so the RPC can derive
      // and verify the active account; the service-role admin client has no JWT.
      const { data, error } = await scopedCaller.rpc('search_users', { p_query: query, p_limit: limit });
      if (error) {
        if (error.code === '42501') throw new HttpError(403, 'Search is unavailable for this account.');
        if (error.code === 'P0001') throw new HttpError(429, 'Too many searches. Please wait and try again.');
        if (error.code === '22023') throw new HttpError(400, 'Enter at least 2 characters to search.');
        throw new HttpError(409, 'Search could not be completed. Please try again.');
      }
      const rows = Array.isArray(data) ? data : [];
      // Avatars are signed server-side only for results the caller may see; the
      // RPC itself never returns raw storage paths.
      const enriched = await Promise.all(rows.map(async (row: any) => {
        if (!row || typeof row !== 'object' || row.has_photo !== true || row.photo_visible !== true) return { ...(row && typeof row === 'object' ? row : {}), photo_url: null };
        let photoUrl: string | null = null;
        try {
          const profile = await admin.from('profiles').select('avatar_url,photo_object_path').eq('id', row.id).maybeSingle();
          if (!profile.error && profile.data) {
            if (profile.data.avatar_url) {
              const signed = await admin.storage.from('profile-photos').createSignedUrl(profile.data.avatar_url, 120);
              if (!signed.error && signed.data?.signedUrl) photoUrl = signed.data.signedUrl;
            } else if (profile.data.photo_object_path) {
              const signed = await admin.storage.from('app-photos').createSignedUrl(profile.data.photo_object_path, 120);
              if (!signed.error && signed.data?.signedUrl) photoUrl = signed.data.signedUrl;
            }
          }
        } catch { /* Avatar enrichment is optional. */ }
        return { ...row, photo_url: photoUrl };
      }));
      return jsonResponse({ data: enriched }, 200, req);
    }

    if (action === 'get_waitlist_signups') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to manage the waitlist.');
      const status = body.status == null || body.status === '' ? null : text(body.status, 5, 12, 'Waitlist status');
      if (status && !['waiting','invited','accepted','declined'].includes(status)) throw new HttpError(400, 'Choose a listed waitlist status.');
      const { data, error } = await caller.rpc('admin_list_waitlist', { p_actor_id: user.id, p_status: status, p_limit: 500 });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'The waitlist could not be loaded.');
      return jsonResponse({ data }, 200, req);
    }
    if (action === 'update_waitlist_signup') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to manage the waitlist.');
      const id = uuid(body.id, 'Waitlist signup');
      const status = text(body.status, 5, 12, 'Waitlist status');
      if (!['waiting','invited','accepted','declined'].includes(status)) throw new HttpError(400, 'Choose a listed waitlist status.');
      const { data, error } = await caller.rpc('admin_update_waitlist_status', { p_actor_id: user.id, p_signup_id: id, p_status: status });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 409, 'The waitlist status could not be updated.');
      return jsonResponse({ data }, 200, req);
    }
    if (action === 'get_early_access_grants') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to manage early access grants.');
      const { data, error } = await caller.rpc('admin_list_early_access_grants', { p_actor_id: user.id, p_limit: 500 });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'Early access grants could not be loaded.');
      return jsonResponse({ data }, 200, req);
    }
    if (action === 'generate_early_access_grants') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to generate early access grants.');
      const privilegeType = text(body.privilegeType, 5, 30, 'Privilege type');
      if (!['early_supporter','priority_verification','plus_trial_days','boost_credit','combined'].includes(privilegeType)) throw new HttpError(400, 'Choose a listed privilege type.');
      const privilegeValue = body.privilegeValue && typeof body.privilegeValue === 'object' && !Array.isArray(body.privilegeValue) ? body.privilegeValue as Record<string, unknown> : {};
      if (JSON.stringify(privilegeValue).length > 2000) throw new HttpError(400, 'Privilege settings are too long.');
      const email = body.email == null || body.email === '' ? null : text(body.email, 5, 254, 'Email').toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
      let expiresAt: string | null = null;
      if (body.expiresAt != null && body.expiresAt !== '') {
        const parsed = Date.parse(String(body.expiresAt));
        if (!Number.isFinite(parsed) || parsed <= Date.now()) throw new HttpError(400, 'Choose a future expiry date.');
        expiresAt = new Date(parsed).toISOString();
      }
      const count = body.count == null || body.count === '' ? 1 : Math.trunc(Number(body.count));
      if (!Number.isFinite(count) || count < 1 || count > 50) throw new HttpError(400, 'Generate between 1 and 50 invite codes.');
      if (count > 1 && email) throw new HttpError(400, 'Email-bound grants are generated one at a time.');
      const inviteCode = body.inviteCode == null || body.inviteCode === '' ? null : text(body.inviteCode, 6, 40, 'Invite code').toUpperCase();
      if (count > 1) {
        const { data, error } = await caller.rpc('admin_generate_invite_codes', { p_actor_id: user.id, p_count: count, p_privilege_type: privilegeType, p_privilege_value: privilegeValue, p_expires_at: expiresAt });
        if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : 409, 'Invite codes could not be generated.');
        return jsonResponse({ data }, 201, req);
      }
      const { data, error } = await caller.rpc('admin_generate_early_access_grant', { p_actor_id: user.id, p_email: email, p_privilege_type: privilegeType, p_privilege_value: privilegeValue, p_expires_at: expiresAt, p_invite_code: inviteCode });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '23505' ? 409 : error.code === '22023' ? 400 : 409, 'The early access grant could not be generated.');
      return jsonResponse({ data }, 201, req);
    }

    if (action === 'get_social_profile') {
      const profileId = uuid(body.userId, 'Profile');
      const { data: profile, error: profileError } = await admin.from('profiles')
        .select('id,display_name,created_at,username,bio,school_attended,relationship_status,city,state_name,country,visibility,photo_object_path,avatar_url')
        .eq('id', profileId).maybeSingle();
      if (profileError || !profile) throw new HttpError(404, 'This profile is unavailable.');
      const [{ count: followers, error: followersError }, { count: following, error: followingError }, { count: posts, error: postsError }, { data: relation, error: relationError }] = await Promise.all([
        caller.from('social_follows').select('follower_id', { count: 'exact', head: true }).eq('followed_id', profileId),
        caller.from('social_follows').select('followed_id', { count: 'exact', head: true }).eq('follower_id', profileId),
        caller.from('social_posts').select('id', { count: 'exact', head: true }).eq('author_id', profileId).eq('status', 'published'),
        caller.from('social_follows').select('follower_id').eq('follower_id', user.id).eq('followed_id', profileId).maybeSingle(),
      ]);
      if (followersError || followingError || postsError || relationError) throw new Error('Profile details could not be loaded.');
      const blocked = await caller.from('user_blocks').select('blocker_id').or(`and(blocker_id.eq.${user.id},blocked_id.eq.${profileId}),and(blocker_id.eq.${profileId},blocked_id.eq.${user.id})`).limit(1);
      if (blocked.error) throw new Error('Profile visibility could not be checked.');
      if (blocked.data?.length) throw new HttpError(404, 'This profile is unavailable.');
      const { data: businesses, error: businessError } = await admin.from('service_listings')
        .select('id,business_name,category_key,description,broad_area,price_note')
        .eq('owner_id', profileId).eq('status', 'approved')
        .order('created_at', { ascending: false }).limit(3);
      if (businessError) throw new Error('Business profile details could not be loaded.');
      const { data: badge, error: badgeError } = await admin.from('profile_badges').select('badge_key').eq('user_id', profileId).eq('badge_key', 'early_supporter').maybeSingle();
      if (badgeError) throw new Error('Profile details could not be loaded.');
      const visibility = profile.visibility && typeof profile.visibility === 'object' ? profile.visibility as Record<string, string> : {};
      const canSee = (key: string) => profileId === user.id || visibility[key] === 'public' || visibility[key] === 'community';
      const city = canSee('city') ? profile.city : null;
      const stateName = canSee('state_name') ? profile.state_name : null;
      let photoUrl: string | null = null;
      if (canSee('photo')) {
        if (profile.avatar_url) {
          const signed = await admin.storage.from('profile-photos').createSignedUrl(profile.avatar_url, 120);
          if (!signed.error) photoUrl = signed.data.signedUrl;
        } else if (profile.photo_object_path) {
          const signed = await admin.storage.from('app-photos').createSignedUrl(profile.photo_object_path, 120);
          if (!signed.error) photoUrl = signed.data.signedUrl;
        }
      }
      const visibleProfile = {
        id: profile.id,
        display_name: profile.display_name,
        created_at: profile.created_at,
        username: profile.username ?? null,
        bio: canSee('bio') ? profile.bio : null,
        school_attended: canSee('school_attended') ? profile.school_attended : null,
        relationship_status: canSee('relationship_status') ? profile.relationship_status : null,
        location_label: city || stateName ? [city, stateName].filter(Boolean).join(', ') : null,
        photo_url: photoUrl,
        early_supporter: Boolean(badge),
      };
      return jsonResponse({ data: { ...visibleProfile, followers_count: followers ?? 0, following_count: following ?? 0, posts_count: posts ?? 0, is_following: Boolean(relation), businesses: businesses ?? [] } }, 200, req);
    }

    if (action === 'get_social_comments') {
      const postId = uuid(body.postId, 'Post');
      const { data, error } = await caller.from('social_comments').select('id,post_id,author_id,parent_id,body,created_at').eq('post_id', postId).eq('status', 'published').order('created_at', { ascending: true }).limit(100);
      if (error) throw new Error('Comments could not be loaded.');
      const blocked = await caller.from('user_blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`).limit(200);
      if (blocked.error) throw new Error('Comment visibility could not be checked.');
      const hidden = new Set((blocked.data ?? []).map((x: any) => x.blocker_id === user.id ? x.blocked_id : x.blocker_id));
      const authors = [...new Set((data ?? []).map((x: any) => x.author_id))];
      const profileRows = authors.length ? await caller.from('profiles').select('id,display_name').in('id', authors) : { data: [], error: null };
      if (profileRows.error) throw new Error('Comment authors could not be loaded.');
      const names = new Map((profileRows.data ?? []).map((x: any) => [x.id, x.display_name]));
      return jsonResponse({ data: (data ?? []).filter((x: any) => !hidden.has(x.author_id)).map((x: any) => ({ ...x, profiles: { display_name: names.get(x.author_id) ?? null } })) }, 200, req);
    }

    if (action === 'get_social_connections') {
      const profileId = uuid(body.userId, 'Profile');
      const kind = text(body.kind, 8, 10, 'Connection type');
      if (!['followers', 'following'].includes(kind)) throw new HttpError(400, 'Choose followers or following.');
      const column = kind === 'followers' ? 'follower_id' : 'followed_id';
      const otherColumn = kind === 'followers' ? 'followed_id' : 'follower_id';
      const { data, error } = await caller.from('social_follows').select(column).eq(otherColumn, profileId).order('created_at', { ascending: false }).limit(100);
      if (error) throw new Error('This connection list could not be loaded.');
      const ids = (data ?? []).map((row: any) => row[column]);
      const blocks = await caller.from('user_blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`).limit(200);
      if (blocks.error) throw new Error('Connection visibility could not be checked.');
      const hidden = new Set((blocks.data ?? []).map((x: any) => x.blocker_id === user.id ? x.blocked_id : x.blocker_id));
      const visibleIds = ids.filter((id: string) => !hidden.has(id));
      if (!visibleIds.length) return jsonResponse({ data: [] }, 200, req);
      const [{ data: profileRows, error: profileRowsError }, { data: badgeRows, error: badgeError }, { data: followRows, error: followError }] = await Promise.all([
        admin.from('profiles').select('id,display_name,username,city,state_name,visibility,photo_object_path,avatar_url').in('id', visibleIds),
        admin.from('profile_badges').select('user_id').in('user_id', visibleIds).eq('badge_key', 'early_supporter'),
        caller.from('social_follows').select('followed_id').eq('follower_id', user.id).in('followed_id', visibleIds),
      ]);
      if (profileRowsError) throw new Error('Connection profiles could not be loaded.');
      if (badgeError) throw new Error('Connection badges could not be loaded.');
      if (followError) throw new Error('Connection follow state could not be loaded.');
      const profilesById = new Map((profileRows ?? []).map((row: any) => [row.id, row]));
      const earlySupporters = new Set((badgeRows ?? []).map((row: any) => row.user_id));
      const following = new Set((followRows ?? []).map((row: any) => row.followed_id));
      const connections = await Promise.all(visibleIds.map(async (id: string) => {
        const profile = profilesById.get(id);
        const visibility = profile?.visibility && typeof profile.visibility === 'object' ? profile.visibility as Record<string, string> : {};
        const canSee = (key: string) => Boolean(profile) && (id === user.id || visibility[key] === 'public' || visibility[key] === 'community');
        const city = canSee('city') ? profile?.city : null;
        const stateName = canSee('state_name') ? profile?.state_name : null;
        let photoUrl: string | null = null;
        if (canSee('photo')) {
          if (profile?.avatar_url) {
            const signed = await admin.storage.from('profile-photos').createSignedUrl(profile.avatar_url, 120);
            if (!signed.error) photoUrl = signed.data.signedUrl;
          } else if (profile?.photo_object_path) {
            const signed = await admin.storage.from('app-photos').createSignedUrl(profile.photo_object_path, 120);
            if (!signed.error) photoUrl = signed.data.signedUrl;
          }
        }
        return {
          id,
          display_name: profile?.display_name || 'Project Goke member',
          username: profile?.username ?? null,
          city,
          state_name: stateName,
          location_label: city || stateName ? [city, stateName].filter(Boolean).join(', ') : null,
          photo_url: photoUrl,
          early_supporter: earlySupporters.has(id),
          is_following: following.has(id),
        };
      }));
      return jsonResponse({ data: connections }, 200, req);
    }

    if (action === 'get_sponsor_workspace') {
      const { data: profileRow, error: profileError } = await caller.from('profiles').select('adult_verified_at').eq('id', user.id).maybeSingle();
      if (profileError) throw new Error('Sponsor eligibility could not be checked.');
      const { data: profile, error: sponsorError } = await caller.from('sponsor_profiles').select('organisation_name,benefactor_type,title_role,country,state_town,created_at,updated_at').eq('user_id', user.id).maybeSingle();
      if (sponsorError) throw new Error('Your sponsor profile could not be loaded.');
      const { data: requests, error: requestsError } = await caller.from('sponsor_requests')
        .select('id,item_title,quantity,institution_id,institution_name,state_name,category,support_type,target_country,currency,estimated_value_kobo,note,photo_id,status,review_reason,reviewed_at,fulfilled_at,published_at,created_at,updated_at')
        .eq('sponsor_id', user.id).order('created_at', { ascending: false }).limit(100);
      if (requestsError) throw new Error('Your sponsored contributions could not be loaded.');
      return jsonResponse({ data: { adultVerified: Boolean(profileRow?.adult_verified_at), profile: profile ?? null, requests: requests ?? [] } }, 200, req);
    }

    if (action === 'save_sponsor_profile') {
      const organisationName = text(body.organisationName, 2, 120, 'Organisation or group name');
      const benefactorType = text(body.benefactorType, 2, 30, 'Benefactor type');
      if (!sponsorBenefactorTypes.has(benefactorType)) throw new HttpError(400, 'Choose a listed benefactor type.');
      const country = text(body.country, 2, 80, 'Country');
      const stateTown = text(body.stateTown, 2, 120, 'State or town');
      const titleRole = body.titleRole == null || body.titleRole === '' ? null : text(body.titleRole, 2, 120, 'Title or role');
      const { data, error } = await caller.rpc('save_sponsor_profile', {
        p_user_id: user.id, p_organisation_name: organisationName,
        p_benefactor_type: benefactorType, p_country: country,
        p_state_town: stateTown, p_title_role: titleRole,
      });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : 409, 'Your sponsor profile could not be saved. Check your details and try again.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'create_sponsor_request') {
      const itemTitle = text(body.itemTitle, 2, 120, 'Item or programme');
      const quantity = text(body.quantity, 1, 60, 'Quantity');
      const institutionId = body.institutionId == null || body.institutionId === '' ? null : uuid(body.institutionId, 'Institution');
      const institutionName = body.institutionName == null || body.institutionName === '' ? null : text(body.institutionName, 2, 160, 'Institution name');
      const stateName = body.stateName == null || body.stateName === '' ? null : text(body.stateName, 2, 60, 'State');
      const supportType = text(body.supportType, 2, 40, 'Support type');
      if (!sponsorSupportTypes.has(supportType)) throw new HttpError(400, 'Choose a listed support type.');
      const targetCountry = text(body.targetCountry, 2, 80, 'Target recipient country');
      if (targetCountry !== 'Nigeria') throw new HttpError(400, 'Sponsorship is available in Nigeria only right now.');
      const currency = text(body.currency, 3, 3, 'Currency').toUpperCase();
      if (!sponsorCurrencies.has(currency)) throw new HttpError(400, 'Choose a listed currency.');
      const amount = Number(body.amount);
      const estimatedValueMinor = Math.round(amount * 100);
      if (!Number.isFinite(amount) || !Number.isSafeInteger(estimatedValueMinor) || estimatedValueMinor < 100 || estimatedValueMinor > 100000000000) throw new HttpError(400, 'Enter an amount from 1 to 1,000,000,000.');
      const note = body.note == null || body.note === '' ? null : text(body.note, 1, 1000, 'Note for reviewers');
      const photoId = body.photoId == null || body.photoId === '' ? null : uuid(body.photoId, 'Photo');
      const { data, error } = await caller.rpc('create_sponsor_request', {
        p_user_id: user.id, p_item_title: itemTitle, p_quantity: quantity,
        p_institution_id: institutionId, p_institution_name: institutionName,
        p_state_name: stateName, p_support_type: supportType,
        p_target_country: targetCountry, p_currency: currency,
        p_estimated_value_kobo: estimatedValueMinor, p_note: note, p_photo_id: photoId,
      });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : error.code === 'P0001' ? 429 : 409, 'Your contribution could not be submitted. Check the details and try again.');
      return jsonResponse({ data, message: 'Your contribution was sent for review.' }, 201, req);
    }

    if (action === 'get_sponsor_review_queue') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to review sponsor contributions.');
      const { data: requests, error } = await caller.from('sponsor_requests')
        .select('id,sponsor_id,item_title,quantity,institution_name,state_name,category,support_type,target_country,currency,estimated_value_kobo,note,photo_id,status,review_reason,created_at,reviewed_at,fulfilled_at,published_at')
        .order('created_at', { ascending: true }).limit(100);
      if (error) throw new Error('Sponsor review queue could not be loaded.');
      const sponsorIds = [...new Set((requests ?? []).map((row: any) => row.sponsor_id))];
      const names = new Map<string, string>();
      if (sponsorIds.length) {
        const { data: profiles, error: profileError } = await admin.from('sponsor_profiles').select('user_id,organisation_name').in('user_id', sponsorIds);
        if (profileError) throw new Error('Sponsor names could not be loaded.');
        for (const row of profiles ?? []) names.set(row.user_id, row.organisation_name);
      }
      return jsonResponse({ data: { requests: (requests ?? []).map((row: any) => ({
        ...row, sponsor_name: names.get(row.sponsor_id) ?? 'Sponsor',
        note: undefined, photo_id: undefined, has_photo: Boolean(row.photo_id),
      })) } }, 200, req);
    }

    if (action === 'review_sponsor_request') {
      if (!roles.includes('admin') || aal !== 'aal2') throw new HttpError(403, 'Administrator access with two-step verification is required to review sponsor contributions.');
      const id = uuid(body.id, 'Sponsor contribution');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      if (!['approve', 'decline', 'fulfill'].includes(decision)) throw new HttpError(400, 'Choose approve, decline or mark fulfilled.');
      const { data, error } = await caller.rpc('review_sponsor_request', { p_actor_id: user.id, p_request_id: id, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : error.code === '22023' ? 400 : 409, 'This sponsor contribution could not be reviewed. Check its current status and try again.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_news_reporter_status') {
      const { data: profile, error: profileError } = await caller.from('profiles').select('account_type').eq('id', user.id).maybeSingle();
      if (profileError) throw new Error('Account type could not be checked.');
      const { data: application, error } = await caller.from('news_reporter_applications')
        .select('status,review_reason,reviewed_at,created_at').eq('user_id', user.id).maybeSingle();
      if (error) throw new Error('Reporter status could not be loaded.');
      return jsonResponse({ data: {
        accountType: profile?.account_type ?? 'regular',
        status: application?.status ?? 'not_applied',
        reviewReason: application?.review_reason ?? null,
        reviewedAt: application?.reviewed_at ?? null,
      } }, 200, req);
    }

    if (action === 'apply_news_reporter') {
      const note = body.note == null || body.note === '' ? null : text(body.note, 1, 1000, 'Application note');
      const { data, error } = await caller.rpc('apply_news_reporter', { p_user_id: user.id, p_note: note });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : 409, 'Your reporter application could not be submitted. Complete account verification first.');
      return jsonResponse({ data, message: 'Your reporter application was sent for review.' }, 201, req);
    }

    if (action === 'get_news_reporter_queue') {
      if (aal !== 'aal2' || !(roles.includes('admin') || roles.includes('editor'))) throw new HttpError(403, 'Administrator or editor access with two-step verification is required to review reporter applications.');
      const { data: applications, error } = await caller.from('news_reporter_applications')
        .select('user_id,status,note,review_reason,created_at').eq('status','pending_review').order('created_at', { ascending: true }).limit(100);
      if (error) throw new Error('Reporter queue could not be loaded.');
      const ids = (applications ?? []).map((row: any) => row.user_id);
      const profiles = ids.length ? await admin.from('profiles').select('id,display_name,account_type').in('id', ids) : { data: [], error: null };
      if (profiles.error) throw new Error('Applicant details could not be loaded.');
      const names = new Map((profiles.data ?? []).map((row: any) => [row.id, row]));
      return jsonResponse({ data: { requests: (applications ?? []).map((row: any) => ({
        ...row, display_name: names.get(row.user_id)?.display_name ?? 'Project Goke member',
        account_type: names.get(row.user_id)?.account_type ?? 'regular',
      })) } }, 200, req);
    }

    if (action === 'review_news_reporter') {
      if (aal !== 'aal2' || !(roles.includes('admin') || roles.includes('editor'))) throw new HttpError(403, 'Administrator or editor access with two-step verification is required to review reporter applications.');
      const applicantId = uuid(body.userId, 'Applicant');
      const decision = text(body.decision, 5, 10, 'Decision');
      const reason = text(body.reason, 5, 1000, 'Review reason');
      if (!['approve', 'reject'].includes(decision)) throw new HttpError(400, 'Choose approve or reject.');
      const { data, error } = await caller.rpc('review_news_reporter', { p_actor_id: user.id, p_applicant_id: applicantId, p_decision: decision, p_reason: reason });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : error.code === '22023' ? 400 : 409, 'The reporter decision could not be saved. Check the application status and try again.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_profile_details') {
      const { data, error } = await caller.rpc('get_profile_details', { p_user_id: user.id });
      if (error) throw new Error('Your profile could not be loaded.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'save_profile_details') {
      const username = body.username == null || body.username === '' ? null : text(body.username, 3, 30, 'Username');
      if (username && !/^[a-zA-Z0-9_]{3,30}$/.test(username)) throw new HttpError(400, 'Use 3–30 letters, numbers or underscores for your username.');
      const bio = body.bio == null || body.bio === '' ? null : text(body.bio, 1, 300, 'About');
      const schoolAttended = body.schoolAttended == null || body.schoolAttended === '' ? null : text(body.schoolAttended, 2, 160, 'School attended');
      const relationshipStatus = body.relationshipStatus == null || body.relationshipStatus === '' ? null : text(body.relationshipStatus, 5, 20, 'Relationship status');
      const city = body.city == null || body.city === '' ? null : text(body.city, 2, 80, 'City');
      const stateName = body.stateName == null || body.stateName === '' ? null : text(body.stateName, 2, 60, 'State');
      const country = body.country == null || body.country === '' ? 'Nigeria' : text(body.country, 2, 80, 'Country');
      const visibility = body.visibility && typeof body.visibility === 'object' && !Array.isArray(body.visibility) ? body.visibility : {};
      const locationPermission = body.locationPermission === true;
      const latitude = body.latitude == null || body.latitude === '' ? null : Number(body.latitude);
      const longitude = body.longitude == null || body.longitude === '' ? null : Number(body.longitude);
      if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) throw new HttpError(400, 'Check your location details.');
      if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) throw new HttpError(400, 'Check your location details.');
      const displayName = body.displayName == null || body.displayName === '' ? null : text(body.displayName, 1, 80, 'Full name');
      const { data, error } = await caller.rpc('save_profile_details', {
        p_user_id: user.id, p_username: username, p_bio: bio,
        p_school_attended: schoolAttended, p_relationship_status: relationshipStatus,
        p_city: city, p_state_name: stateName, p_country: country,
        p_visibility: visibility, p_location_permission: locationPermission,
        p_latitude: latitude, p_longitude: longitude,
        p_display_name: displayName,
      });
      if (error) throw new HttpError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : 409, 'Your profile could not be saved. Check the field lengths and try again.');
      return jsonResponse({ data, message: 'Profile saved.' }, 200, req);
    }

    if (action === 'save_profile_photo') {
      const photoId = uuid(body.photoId, 'Photo');
      const { data, error } = await caller.rpc('save_profile_photo', { p_user_id: user.id, p_media_id: photoId });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, 'Your profile photo could not be saved. Upload the photo again.');
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'save_profile_avatar') {
      const avatarPath = text(body.avatarPath, 10, 200, 'Photo');
      if (!avatarPath.startsWith(`${user.id}/`)) throw new HttpError(400, 'That photo location is not allowed.');
      const { data, error } = await caller.rpc('save_profile_avatar', { p_user_id: user.id, p_avatar_path: avatarPath });
      if (error) throw new HttpError(error.code === '22023' ? 400 : error.code === '42501' ? 403 : 409, "Couldn't save your changes. Try again.");
      return jsonResponse({ data, message: 'Profile photo saved.' }, 200, req);
    }

    if (action === 'get_crypto_interest_status') {
      const { data, error } = await caller.rpc('get_crypto_interest_status', { p_user_id: user.id });
      if (error) throw new Error("We couldn't check your Crypto Earn request. Try again.");
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'register_crypto_interest') {
      const { data, error } = await caller.rpc('register_crypto_interest', { p_user_id: user.id });
      if (error) throw new HttpError(error.code === '42501' ? 403 : 409, "We couldn't save your request. Try again.");
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'get_profile_photo') {
      const { data: profile, error } = await caller.from('profiles').select('photo_object_path,avatar_url').eq('id', user.id).maybeSingle();
      if (error) throw new Error('Your profile photo could not be loaded.');
      if (profile?.avatar_url) {
        const signed = await admin.storage.from('profile-photos').createSignedUrl(profile.avatar_url, 120);
        if (signed.error) throw new HttpError(404, 'Profile photo unavailable.');
        return jsonResponse({ data: { url: signed.data.signedUrl } }, 200, req);
      }
      if (!profile?.photo_object_path) return jsonResponse({ data: null }, 200, req);
      const signed = await admin.storage.from('app-photos').createSignedUrl(profile.photo_object_path, 120);
      if (signed.error) throw new HttpError(404, 'Profile photo unavailable.');
      return jsonResponse({ data: { url: signed.data.signedUrl } }, 200, req);
    }

    throw new HttpError(400, 'That option is not available right now.');
  } catch (error) { return handleError(error, req); }
}

Deno.serve(async (req: Request) => {
  const configured = Deno.env.get('APP_ALLOWED_ORIGINS')?.split(',').map(value => value.trim()).filter(Boolean);
  const allowedOrigins = new Set(configured?.length ? configured : defaultAllowedOrigins);
  const origin = req.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ error: 'This origin is not allowed.' }), { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin' } });
  }
  const cors = {
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-idempotency-key, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (req.method === 'OPTIONS') {
    const headers = new Headers(cors);
    if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
    return new Response(null, { status: 204, headers });
  }
  const response = await handleProductRequest(req);
  const headers = new Headers(response.headers);
  headers.delete('Access-Control-Allow-Origin');
  if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
