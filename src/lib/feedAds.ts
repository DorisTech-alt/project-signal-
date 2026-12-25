import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { fetchFeedAds, type FeedAd, type FeedAdPolicy, type FeedAdSurface } from '../services/productApi';

// Pure in-feed placement rules shared by Discover, News, Markets and the Sponsor showcase.
// Ads are only ever inserted between organic items: never before the first post,
// never after the last post, never as standalone placeholders.
export type FeedPlacement<T> = { type: 'item'; key: string; item: T } | { type: 'ad'; key: string; ad: FeedAd };

export function placeFeedAds<T extends { id: string }>(items: T[], policy: FeedAdPolicy | null | undefined): FeedPlacement<T>[] {
  if (!policy || !Array.isArray(policy.ads) || policy.ads.length === 0) return items.map(item => ({ type: 'item', key: `post-${item.id}`, item }));
  const every = Math.max(5, Math.min(50, Math.trunc(policy.every) || 5));
  const maxAds = Math.max(0, Math.min(policy.ads.length, Math.trunc(policy.max_ads) || 0));
  const placements: FeedPlacement<T>[] = [];
  let used = 0;
  items.forEach((item, index) => {
    placements.push({ type: 'item', key: `post-${item.id}`, item });
    // Insert only after organic items at multiples of `every`, skip the final position,
    // and consume each sponsored card at most once per feed load.
    const organicCount = index + 1;
    if (used < maxAds && organicCount % every === 0 && index < items.length - 1) {
      const ad = policy.ads[used];
      placements.push({ type: 'ad', key: `feed-ad-${ad.id}`, ad });
      used += 1;
    }
  });
  return placements;
}

// Non-intrusive ad policy hook. Guests, offline sessions and any loading/error
// state resolve to null so feeds simply render organic content without ads.
export function useFeedAds(surface: FeedAdSurface, user: User | null, options: { enabled?: boolean; refreshKey?: number } = {}): FeedAdPolicy | null {
  const { enabled = true, refreshKey = 0 } = options;
  const [policy, setPolicy] = useState<FeedAdPolicy | null>(null);
  useEffect(() => {
    if (!enabled || !user) { setPolicy(null); return; }
    let active = true;
    const load = () => {
      if (!navigator.onLine) { setPolicy(null); return; }
      fetchFeedAds(surface)
        .then(value => { if (active) setPolicy(value && Array.isArray(value.ads) && value.ads.length > 0 ? value : null); })
        .catch(() => { if (active) setPolicy(null); });
    };
    const onOnline = () => load();
    const onOffline = () => setPolicy(null);
    load();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { active = false; window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, [surface, user?.id, enabled, refreshKey]);
  return policy;
}