import { feedback } from '../lib/feedback';
import { readAppFeed } from './feedApi';
import { supabase } from '../lib/supabase';

export type SocialPost = { id:string; author_id:string; author_name:string; author_handle?:string|null; body:string; media_id:string|null; created_at:string; edited_at?:string|null; like_count:number; comment_count:number; liked_by_me:boolean; saved_by_me?:boolean };
export type SocialComment = { id:string; post_id?:string; author_id:string; parent_id?:string|null; body:string; created_at:string; profiles:{display_name:string|null}|null };
export type SocialBusinessListing = { id:string; business_name:string; category_key:string; description:string; broad_area:string; price_note:string|null };
export type SocialProfile = { id:string; display_name:string|null; created_at:string; username?:string|null; bio?:string|null; school_attended?:string|null; relationship_status?:string|null; location_label?:string|null; photo_url?:string|null; early_supporter?:boolean; followers_count:number; following_count:number; posts_count:number; is_following:boolean; businesses:SocialBusinessListing[] };
export type FeedAdSurface = 'discover' | 'news' | 'markets' | 'sponsor';
export type FeedAdTier = 'free' | 'plus' | 'premium';
export type FeedAd = { id:string; sponsor_name:string; headline:string; body:string; cta_label:string; destination_url:string; label:'Sponsored' | 'Promoted' };
export type FeedAdPolicy = { tier:FeedAdTier; every:number; max_ads:number; ads:FeedAd[] };
export const fetchSocialPosts = (followingOnly=false) => list<SocialPost>(followingOnly?'social_following_post_feed':'social_post_feed','id,author_id,author_name,author_handle,body,media_id,created_at,edited_at,like_count,comment_count,liked_by_me,saved_by_me',50,true);
export async function fetchSocialProfile(userId:string):Promise<SocialProfile>{const result=await productAction<{data:SocialProfile}>({action:'get_social_profile',userId});return result.data;}
export async function fetchSocialComments(postId:string):Promise<SocialComment[]>{const result=await productAction<{data:SocialComment[]}>({action:'get_social_comments',postId});return Array.isArray(result?.data)?result.data:[];}
export async function fetchSocialConnections(userId:string,kind:'followers'|'following'){const result=await productAction<{data:{id:string;display_name:string}[]}>({action:'get_social_connections',userId,kind});return result.data??[];}
export async function createSocialComment(postId:string, body:string, parentId?: string | null):Promise<{id:string; post_id?:string; parent_id?:string|null}> {
  const result = await productAction<{data:{id:string; post_id?:string; parent_id?:string|null}}>({action:'create_social_comment',postId,body,...(parentId?{parentId}:{})});
  return result.data;
}
export async function setSocialPostSave(postId:string, saved:boolean):Promise<{post_id?:string; saved:boolean}> {
  const result = await productAction<{data:{post_id?:string; saved:boolean}}>({action:'set_social_post_save',postId,saved});
  return result.data;
}
export async function setSocialPostHide(postId:string, hidden:boolean):Promise<{post_id?:string; hidden:boolean}> {
  const result = await productAction<{data:{post_id?:string; hidden:boolean}}>({action:'set_social_post_hide',postId,hidden});
  return result.data;
}
export async function setSocialAuthorMute(userId:string, muted:boolean):Promise<{author_id?:string; muted:boolean}> {
  const result = await productAction<{data:{author_id?:string; muted:boolean}}>({action:'set_social_author_mute',userId,muted});
  return result.data;
}
export async function updateSocialPost(postId:string, body:string):Promise<{id?:string; body?:string; edited_at?:string|null}> {
  const result = await productAction<{data:{id?:string; body?:string; edited_at?:string|null}}>({action:'update_social_post',postId,body});
  return result.data;
}
export async function deleteSocialPost(postId:string):Promise<{id?:string; status?:string}> {
  const result = await productAction<{data:{id?:string; status?:string}}>({action:'delete_social_post',postId});
  return result.data;
}
const feedAdDefaults: Record<FeedAdTier,{every:number;max_ads:number}> = { free:{every:5,max_ads:2}, plus:{every:10,max_ads:1}, premium:{every:10,max_ads:0} };
function normalizeFeedAd(value: unknown): FeedAd | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const strings = ['id','sponsor_name','headline','body','cta_label','destination_url','label'] as const;
  if (!strings.every(key => typeof row[key] === 'string' && String(row[key]).trim().length > 0)) return null;
  const label = row.label === 'Sponsored' || row.label === 'Promoted' ? row.label : null;
  if (!label) return null;
  const destination = String(row.destination_url).trim();
  try { if (new URL(destination).protocol !== 'https:') return null; } catch { return null; }
  return {
    id: String(row.id).trim(),
    sponsor_name: String(row.sponsor_name).trim().slice(0,120),
    headline: String(row.headline).trim().slice(0,140),
    body: String(row.body).trim().slice(0,400),
    cta_label: String(row.cta_label).trim().slice(0,40),
    destination_url: destination,
    label,
  };
}
export function normalizeFeedAdPolicy(raw: unknown): FeedAdPolicy {
  const fallback: FeedAdPolicy = { tier:'free', ...feedAdDefaults.free, ads:[] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const source = raw as Record<string, unknown>;
  const tier: FeedAdTier = source.tier === 'plus' || source.tier === 'premium' || source.tier === 'free' ? source.tier : 'free';
  const defaults = feedAdDefaults[tier];
  const rawEvery = Number(source.every);
  const rawMax = Number(source.max_ads);
  const every = Number.isFinite(rawEvery) && rawEvery >= defaults.every ? Math.min(50, Math.trunc(rawEvery)) : defaults.every;
  const max_ads = tier === 'premium' ? 0 : Number.isFinite(rawMax) && rawMax >= 0 ? Math.min(defaults.max_ads, Math.trunc(rawMax)) : defaults.max_ads;
  const ads = Array.isArray(source.ads) ? Array.from(new Map(source.ads.map(normalizeFeedAd).filter((ad): ad is FeedAd => Boolean(ad)).map(ad => [ad.id, ad])).values()).slice(0,10) : [];
  return { tier, every, max_ads, ads };
}
export async function fetchFeedAds(surface:FeedAdSurface, limit=5): Promise<FeedAdPolicy> {
  const result = await productAction<{data?:unknown}>({action:'get_feed_ads',surface,limit});
  return normalizeFeedAdPolicy(result?.data);
}
export type BillingTier = 'free' | 'plus' | 'premium';
export type BillingStatus = { tier: BillingTier; status: 'active' | 'expired' | 'revoked' | 'none'; starts_at: string | null; ends_at: string | null };
function isoDateOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
export function normalizeBillingStatus(raw: unknown): BillingStatus {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const rawStatus = source.status;
  const status: BillingStatus['status'] = rawStatus === 'active' || rawStatus === 'expired' || rawStatus === 'revoked' || rawStatus === 'none' ? rawStatus : 'none';
  const tier: BillingTier = status === 'active' && (source.tier === 'plus' || source.tier === 'premium') ? source.tier : 'free';
  return { tier, status, starts_at: isoDateOrNull(source.starts_at), ends_at: isoDateOrNull(source.ends_at) };
}
export async function fetchBillingStatus(): Promise<BillingStatus> {
  const result = await productAction<{data?:unknown}>({action:'get_billing_status'});
  return normalizeBillingStatus(result?.data);
}

export type ProductArea = 'services' | 'communities' | 'news' | 'earn' | 'crypto';
export type ServiceListing = { id: string; business_name: string; category_key: string; description: string; broad_area: string; price_note: string | null; status: string; review_reason: string | null; created_at: string; updated_at?: string };
export type HistoryCursor = { id: string; created_at: string };
export type ServiceReview = { id: string; listing_id: string; rating: number; review_text: string; created_at: string };
export type ServiceInquiry = { id: string; listing_id: string; requester_id: string; provider_id: string; subject: string; status: string; has_review: boolean; created_at: string; updated_at: string; listing_name: string; messages: { id: string; sender_id: string; body: string; created_at: string }[] };
export type Community = { id: string; slug: string; name: string; description: string; rules: string; category_key: string; access_type: 'open' | 'occupation_verified' | 'news_reporter_verified'; created_at: string };
export type CommunityOccupationRequest = { id: string; community_id: string; community_name: string; category_key: string; verified_occupation: string; verified_category: 'artisan' | 'trader'; status: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'revoked'; review_reason: string | null; applicant_note: string | null; created_at: string };
export type CommunityOccupationAccess = { eligible: boolean; occupation: string | null; category: 'artisan' | 'trader' | null; requests: CommunityOccupationRequest[] };
export type CommunityMembership = { community_id: string; status: 'active' | 'muted' | 'left' | 'removed' | 'banned' };
export const fetchMyMemberships = () => list<CommunityMembership>('community_memberships', 'community_id,status', 200, true);
export type CommunityPost = { id: string; community_id: string; community_slug: string; author_name: string | null; is_own: boolean; body: string; created_at: string };
export type NewsArticle = { has_photo:boolean; id: string; title: string; body: string; category_key: string; source_url: string | null; status: string; published_at: string; updated_at: string; retraction_note: string | null; audience?: 'regular' | 'student' };
export type NewsReporterStatus = 'not_applied' | 'pending_review' | 'approved' | 'rejected';
export type NewsReporterState = { accountType: 'regular' | 'student'; status: NewsReporterStatus; reviewReason: string | null; reviewedAt: string | null };
export type NewsReporterReviewItem = { user_id: string; display_name: string; account_type: 'regular' | 'student'; status: 'pending_review'; note: string | null; review_reason: string | null; created_at: string };
export type EarningCampaign = { id: string; title: string; description: string; campaign_type: string; eligibility: string; evidence_instructions: string; reward_kobo: number; max_participants: number; ends_at: string };
export type CryptoCampaign = { id: string; title: string; summary: string; official_url: string; official_domain: string; risk_notes: string; reviewed_at: string; expires_at: string | null };
export type CampaignApplication = { id: string; campaign_id: string; status: string; evidence_text: string | null; evidence_url: string | null; review_reason: string | null; applied_at: string; has_appeal: boolean };
export type RewardEntry = { id: string; entry_type: string; amount_kobo: number; currency: string; reference: string; note: string | null; created_at: string };
export type PayoutRequest = { id: string; amount_kobo: number; status: string; review_reason: string | null; created_at: string };
export type NewsSubmission = { id: string; proposed_title: string; body: string; category_key: string; source_url: string | null; status: string; reviewer_reason: string | null; created_at: string };
export type SponsorBenefactorType = 'Company' | 'Church' | 'Mosque' | 'Traditional Ruler (Oba/Palace)' | 'Community Group' | 'Individual' | 'International';
export type SponsorSupportType = 'Textbooks' | 'Scholarship' | 'Fees' | 'Equipment' | 'Community program';
export type SponsorCurrency = 'NGN' | 'USD' | 'GBP' | 'EUR';
export type SponsorShowcaseItem = {
  id: string; sponsor_name: string; benefactor_type: SponsorBenefactorType;
  item_title: string; quantity: string;
  institution_name: string; state_name: string; category: string;
  support_type: SponsorSupportType; target_country: string; currency: SponsorCurrency;
  estimated_value_kobo: number; status: 'approved' | 'fulfilled';
  published_at: string; fulfilled_at: string | null; has_photo: boolean;
};
export type SponsorProfile = {
  organisation_name: string; benefactor_type: SponsorBenefactorType;
  title_role: string | null; country: string; state_town: string;
  created_at: string; updated_at: string;
};
export type SponsorRequestStatus = 'pending_review' | 'approved' | 'fulfilled' | 'declined';
export type SponsorRequest = {
  id: string; item_title: string; quantity: string; institution_id: string | null;
  institution_name: string; state_name: string; category: string;
  support_type: SponsorSupportType; target_country: string; currency: SponsorCurrency;
  estimated_value_kobo: number; note: string | null; photo_id: string | null;
  status: SponsorRequestStatus; review_reason: string | null;
  reviewed_at: string | null; fulfilled_at: string | null; published_at: string | null;
  created_at: string; updated_at: string;
};
export type SponsorWorkspace = { adultVerified: boolean; profile: SponsorProfile | null; requests: SponsorRequest[] };
export type SponsorReviewRequest = SponsorRequest & { sponsor_id: string; sponsor_name: string; has_photo: boolean };
export const sponsorBenefactorTypes: SponsorBenefactorType[] = ['Company','Church','Mosque','Traditional Ruler (Oba/Palace)','Community Group','Individual','International'];
export const sponsorSupportTypes: SponsorSupportType[] = ['Textbooks','Scholarship','Fees','Equipment','Community program'];
export const sponsorCurrencies: { value: SponsorCurrency; label: string }[] = [
  { value: 'NGN', label: 'NGN · Nigerian naira' },
  { value: 'USD', label: 'USD · US dollar' },
  { value: 'GBP', label: 'GBP · British pound' },
  { value: 'EUR', label: 'EUR · Euro' },
];
export const sponsorProfileCountries = ['Nigeria','Ghana','Kenya','South Africa','United Kingdom','United States','Canada','Other'];
export const fetchSponsorShowcase = () => list<SponsorShowcaseItem>('sponsor_showcase_feed', 'id,sponsor_name,benefactor_type,item_title,quantity,institution_name,state_name,category,support_type,target_country,currency,estimated_value_kobo,status,published_at,fulfilled_at,has_photo', 50);
export async function getSponsorWorkspace(): Promise<SponsorWorkspace> {
  const result = await productAction<{data: SponsorWorkspace}>({action:'get_sponsor_workspace'});
  return result.data;
}
export async function saveSponsorProfile(payload: {
  organisationName: string; benefactorType: SponsorBenefactorType;
  country: string; stateTown: string; titleRole?: string | null;
}) {
  const result = await productAction<{data: SponsorProfile}>({action:'save_sponsor_profile',...payload});
  return result.data;
}
export async function createSponsorRequest(payload: {
  itemTitle: string; quantity: string; institutionId?: string | null;
  institutionName?: string | null; stateName: string;
  supportType: SponsorSupportType; targetCountry: string; currency: SponsorCurrency;
  amount: string | number; note?: string | null; photoId?: string | null;
}) {
  const result = await productAction<{data:{id:string;status:SponsorRequestStatus};message?:string}>({action:'create_sponsor_request',...payload});
  return result;
}
export async function getSponsorReviewQueue(): Promise<SponsorReviewRequest[]> {
  const result = await productAction<{data:{requests?:SponsorReviewRequest[]}}>({action:'get_sponsor_review_queue'});
  return result.data?.requests ?? [];
}
export async function reviewSponsorRequest(id: string, decision: 'approve' | 'decline' | 'fulfill', reason: string) {
  const result = await productAction<{data:{id:string;status:SponsorRequestStatus}}>({action:'review_sponsor_request',id,decision,reason});
  return result.data;
}

async function requireClient() {
  if (!supabase) throw new Error('Online services are unavailable. Please try again later.');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in to use this feature.');
  return supabase;
}
async function list<T>(view: string, columns = '*', limit = 50, authRequired = false): Promise<T[]> {
  if (!supabase) throw new Error('Online services are unavailable. Please try again later.');
  const client = supabase;
  if (['service_listing_feed','service_review_feed','community_directory','community_post_feed','social_post_feed','social_following_post_feed','news_feed','funded_campaign_feed','crypto_campaign_feed','sponsor_showcase_feed'].includes(view)) return readAppFeed<T>(view, limit);
  if (authRequired) { const { data } = await client.auth.getSession(); if (!data.session) throw new Error('Sign in to use this feature.'); }
  const orderColumn = view === 'community_memberships' ? 'joined_at' : view === 'sponsor_showcase_feed' ? 'published_at' : 'created_at';
  const { data, error } = await client.from(view).select(columns).order(orderColumn, { ascending: false }).limit(limit);
  if (error) throw new Error('This list could not be loaded. Please try again.');
  return (data ?? []) as T[];
}
export const fetchServices = () => list<ServiceListing>('service_listing_feed', 'id,business_name,category_key,description,broad_area,price_note,created_at');
export async function fetchMyServiceListings(cursor?: HistoryCursor): Promise<ServiceListing[]> {
  const client=await requireClient();
  let query=client.from('service_listings').select('id,business_name,category_key,description,broad_area,price_note,status,review_reason,created_at,updated_at').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(30);
  if(cursor)query=query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  const {data,error}=await query;
  if(error)throw new Error('Your service listings could not be loaded.');
  return (data??[]) as ServiceListing[];
}
export const fetchServiceReviews = () => list<ServiceReview>('service_review_feed', 'id,listing_id,rating,review_text,created_at', 200);
export async function fetchMyServiceInquiries(): Promise<ServiceInquiry[]> { const result = await productAction<{data: ServiceInquiry[]}>({action:'get_my_service_inquiries'}); return result.data ?? []; }
export const fetchCommunities = () => list<Community>('community_directory', 'id,slug,name,description,rules,category_key,access_type,created_at');
export async function fetchMyCommunityOccupationAccess(): Promise<CommunityOccupationAccess> {
  const result = await productAction<{data: CommunityOccupationAccess}>({action:'get_my_community_occupation_access'});
  return result.data;
}
export const fetchCommunityPosts = () => list<CommunityPost>('community_post_feed', 'id,community_id,community_slug,author_name,is_own,body,created_at', 50, true);
export const fetchNews = () => list<NewsArticle>('news_feed', 'id,title,body,category_key,source_url,status,published_at,updated_at,retraction_note,has_photo,audience');
export async function getNewsReporterState(): Promise<NewsReporterState> {
  const result = await productAction<{data: NewsReporterState}>({action:'get_news_reporter_status'});
  return result.data;
}
export async function applyNewsReporter(note?: string) {
  const result = await productAction<{data:{status:NewsReporterStatus};message?:string}>({action:'apply_news_reporter',...(note ? {note} : {})});
  return result;
}
export async function getNewsReporterQueue(): Promise<NewsReporterReviewItem[]> {
  const result = await productAction<{data:{requests?:NewsReporterReviewItem[]}}>({action:'get_news_reporter_queue'});
  return result.data?.requests ?? [];
}
export async function reviewNewsReporter(userId: string, decision: 'approve' | 'reject', reason: string) {
  const result = await productAction<{data:{user_id:string;status:string}}>({action:'review_news_reporter',userId,decision,reason});
  return result.data;
}
export const fetchEarningCampaigns = () => list<EarningCampaign>('funded_campaign_feed', 'id,title,description,campaign_type,eligibility,evidence_instructions,reward_kobo,max_participants,ends_at', 50, true);
export const fetchCryptoCampaigns = () => list<CryptoCampaign>('crypto_campaign_feed', 'id,title,summary,official_url,official_domain,risk_notes,reviewed_at,expires_at');
export async function fetchMyNewsSubmissions(cursor?: HistoryCursor): Promise<NewsSubmission[]> {
  const client=await requireClient();
  let query=client.from('news_submissions').select('id,proposed_title,body,category_key,source_url,status,reviewer_reason,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(30);
  if(cursor)query=query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
  const {data,error}=await query;
  if(error)throw new Error('Your news submissions could not be loaded.');
  return (data??[]) as NewsSubmission[];
}
export async function fetchMyApplications(): Promise<CampaignApplication[]> { const client = await requireClient(); const [{data: apps,error: appError},{data: appeals,error: appealError}] = await Promise.all([client.from('campaign_applications').select('id,campaign_id,status,evidence_text,evidence_url,review_reason,applied_at').order('applied_at',{ascending:false}).limit(100),client.from('campaign_appeals').select('application_id').limit(100)]); if(appError || appealError) throw new Error('Your campaign activity could not be loaded.'); const appealed = new Set((appeals ?? []).map((a: {application_id:string})=>a.application_id)); return (apps ?? []).map((a: any)=>({...a,has_appeal:appealed.has(a.id)})); }
export const fetchMyRewards = () => list<RewardEntry>('reward_ledger', 'id,entry_type,amount_kobo,currency,reference,note,created_at', 100, true);
export const fetchMyPayoutRequests = () => list<PayoutRequest>('payout_requests', 'id,amount_kobo,status,review_reason,created_at', 50, true);
export type BlockedUser = { blocked_id: string; created_at: string };
export const fetchMyBlockedUsers = () => list<BlockedUser>('user_blocks','blocked_id,created_at',100,true);

export async function productAction<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  const client = await requireClient();
  const { data, error } = await client.functions.invoke('product-api', { body: payload, timeout: 20000 });
  if (error) {
    if (error.context instanceof Response) {
      try { const body = await error.context.clone().json(); if (typeof body?.error === 'string') throw new ProductRequestError(body.error); }
      catch (cause) { if (cause instanceof ProductRequestError) throw cause; }
    }
    throw new Error('The request could not be completed. Please try again.');
  }
  if (data?.error) throw new Error(String(data.error));
  if (!data || typeof data !== 'object' || !Object.prototype.hasOwnProperty.call(data, 'data')) throw new Error('We could not confirm this request. Please try again.');
  if (typeof payload.action === 'string' && !payload.action.startsWith('get_')) feedback('success');
  return data as T;
}

class ProductRequestError extends Error {}

export type RewardBalance = { ledger_kobo: number; reserved_kobo: number; available_kobo: number };
export type PayoutDestination = { id: string; provider_ref: string; masked_label: string };
export async function fetchRewardBalance(): Promise<RewardBalance> {
  const result = await productAction<{data: RewardBalance}>({action:'get_reward_balance'});
  return result.data;
}
export async function fetchPayoutDestinations(): Promise<PayoutDestination[]> {
  const client = await requireClient();
  const { data, error } = await client.from('payout_destinations').select('id,provider_ref,masked_label').eq('status','verified').order('created_at',{ascending:false}).limit(50);
  if (error) throw new Error('Payout destinations could not be loaded.');
  return data ?? [];
}
