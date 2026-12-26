const feedAdDefaults: Record<FeedAdTier,{every:number;max_ads:number}> = { free:{every:5,max_ads:2}, plus:{every:10,max_ads:1}, premium:{every:10,max_ads:0} };
import { readAppFeed } from './feedApi';
import { supabase } from '../lib/supabase';
export type FeedAdSurface = 'discover' | 'news' | 'markets' | 'sponsor';
export type FeedAdTier = 'free' | 'plus' | 'premium';
export type FeedAd = { id:string; sponsor_name:string; headline:string; body:string; cta_label:string; destination_url:string; label:'Sponsored' | 'Promoted' };
export type FeedAdPolicy = { tier:FeedAdTier; every:number; max_ads:number; ads:FeedAd[] };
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

  return data as T;
}

class ProductRequestError extends Error {}

