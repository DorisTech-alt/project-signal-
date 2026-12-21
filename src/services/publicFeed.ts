import { readAppFeed } from './feedApi';

export type PublicNeedSummary = {
  id: string;
  category_key: string;
  broad_area_label: string;
  summary_text: string;
  people_count: number;
  published_at: string;
};

/**
 * Reads only the database's explicit privacy-gated view. Never query raw needs,
 * demand_signals or public_need_summaries from the browser.
 */
export async function fetchPublicNeedSummaries(): Promise<PublicNeedSummary[]> {
  return readAppFeed<PublicNeedSummary>('need_summary_feed', 100);
}


export type PublicProposal = {
  id: string;
  public_summary_id: string;
  provider_profile_id: string;
  provider_label: string;
  title: string;
  price_amount_kobo: number;
  price_currency: 'NGN';
  inclusions: string;
  exclusions: string;
  availability: string;
  capacity: string;
  cancellation_refund_terms: string;
  check_disclosure: string;
  expires_at: string;
  terms_version: number;
  published_at: string;
};

/** Read only the allowlisted public proposal view; the source proposal/provider tables stay private. */
export async function fetchPublicProposals(): Promise<PublicProposal[]> {
  return readAppFeed<PublicProposal>('public_proposal_feed', 100);
}
