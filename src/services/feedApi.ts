import { supabase, publishableKey } from '../lib/supabase';
export type AppFeedOptions = { after?: string; afterId?: string; communityId?: string };
export async function readAppFeed<T>(feed: string, limit = 50, options?: AppFeedOptions): Promise<T[]> {
  if (!supabase) throw new Error('Online services are unavailable. Please try again later.');
  const body = {
    feed,
    limit: Math.max(1, Math.min(Math.trunc(limit) || 50, 100)),
    ...(options?.after ? { after: options.after } : {}),
    ...(options?.afterId ? { afterId: options.afterId } : {}),
    ...(options?.communityId ? { communityId: options.communityId } : {}),
  };
  let { data, error } = await supabase.functions.invoke('public-feed', { timeout: 20000, body });
  // Expired/unverified saved sessions must not prevent guest access to public content.
  // Member-only feeds never fall back and still require a verified session.
  const publicFeeds = ['need_summary_feed','public_proposal_feed','service_listing_feed','service_review_feed','community_directory','news_feed','crypto_campaign_feed','sponsor_showcase_feed','official_welcome_feed'];
  if (error?.context instanceof Response && error.context.status === 401 && publicFeeds.includes(feed)) {
    ({ data, error } = await supabase.functions.invoke('public-feed', { timeout: 20000, body, headers: { Authorization: `Bearer ${publishableKey}` } }));
  }
  if (error) {
    if (error.context instanceof Response) {
      const status = error.context.status;
      if (status === 429) throw new Error('Too many requests. Please wait before refreshing.');
      if (status === 401) throw new Error('Your session has expired. Please sign in again.');
      if (status === 403) throw new Error('This content is unavailable for your account.');
      if (status === 404) throw new Error('This service needs an update. Please try again later.');
      if (status >= 500) throw new Error('The service is temporarily unavailable. Please try again.');
    }
    throw new Error('Could not load this list. Check your connection and try again.');
  }
  if (!Array.isArray(data?.data)) throw new Error('The service returned an invalid list. Please try again.');
  return data.data as T[];
}
