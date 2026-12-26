import { readAppFeed } from './feedApi';
import { supabase } from '../lib/supabase';
export type Community = { id: string; slug: string; name: string; description: string; rules: string; category_key: string; access_type: 'open' | 'occupation_verified' | 'news_reporter_verified'; created_at: string };
export type NewsArticle = { has_photo:boolean; id: string; title: string; body: string; category_key: string; source_url: string | null; status: string; published_at: string; updated_at: string; retraction_note: string | null; audience?: 'regular' | 'student' };
export type NewsReporterReviewItem = { user_id: string; display_name: string; account_type: 'regular' | 'student'; status: 'pending_review'; note: string | null; review_reason: string | null; created_at: string };
export type SponsorBenefactorType = 'Company' | 'Church' | 'Mosque' | 'Traditional Ruler (Oba/Palace)' | 'Community Group' | 'Individual' | 'International';
export type SponsorSupportType = 'Textbooks' | 'Scholarship' | 'Fees' | 'Equipment' | 'Community program';
export type SponsorCurrency = 'NGN' | 'USD' | 'GBP' | 'EUR';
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
export type SponsorReviewRequest = SponsorRequest & { sponsor_id: string; sponsor_name: string; has_photo: boolean };
export async function getSponsorReviewQueue(): Promise<SponsorReviewRequest[]> {
  const result = await productAction<{data:{requests?:SponsorReviewRequest[]}}>({action:'get_sponsor_review_queue'});
  return result.data?.requests ?? [];
}
export async function reviewSponsorRequest(id: string, decision: 'approve' | 'decline' | 'fulfill', reason: string) {
  const result = await productAction<{data:{id:string;status:SponsorRequestStatus}}>({action:'review_sponsor_request',id,decision,reason});
  return result.data;
}
export const fetchCommunities = () => list<Community>('community_directory', 'id,slug,name,description,rules,category_key,access_type,created_at');
export const fetchNews = () => list<NewsArticle>('news_feed', 'id,title,body,category_key,source_url,status,published_at,updated_at,retraction_note,has_photo,audience');
export async function getNewsReporterQueue(): Promise<NewsReporterReviewItem[]> {
  const result = await productAction<{data:{requests?:NewsReporterReviewItem[]}}>({action:'get_news_reporter_queue'});
  return result.data?.requests ?? [];
}
export async function reviewNewsReporter(userId: string, decision: 'approve' | 'reject', reason: string) {
  const result = await productAction<{data:{user_id:string;status:string}}>({action:'review_news_reporter',userId,decision,reason});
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

