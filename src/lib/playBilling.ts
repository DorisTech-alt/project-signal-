export type BillingInterval = 'monthly' | 'yearly';
export type PaidPlanTier = 'plus' | 'premium';

export type PlayBillingAdapter = {
  priceLabel(tier: PaidPlanTier, interval: BillingInterval): string;
  purchase(tier: PaidPlanTier, interval: BillingInterval): Promise<void>;
  restorePurchases(): Promise<void>;
};

export const PLAY_STORE_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions?package=ng.projectsignal.app';

export function getPlayBillingAdapter(): PlayBillingAdapter | null {
  // No Google Play Billing plugin, product IDs, or server-side purchase
  // verification are wired in this build. Keep the page in its pending state
  // instead of simulating a local unlock.
  return null;
}
