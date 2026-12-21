import { supabase } from '../lib/supabase';

export type ProposalInterestLevel = 'curious' | 'likely' | 'terms_review';
export type ProposalInterestResult = {
  proposal_id: string;
  interest_level: ProposalInterestLevel;
  binding_purchase: false;
};

/** Record a non-binding interest level through the authenticated Edge Function. */
export async function setProposalInterest(proposalId: string, interestLevel: ProposalInterestLevel): Promise<ProposalInterestResult> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) throw new Error('A valid proposal id is required.');
  const { data, error } = await supabase.functions.invoke('set-proposal-interest', {
    body: { proposalId, interestLevel },
  });
  if (error) throw new Error(await friendlyFunctionError(error));
  if (!data?.data?.proposal_id || data.data.binding_purchase !== false) {
    throw new Error('The server did not confirm a non-binding interest record. Please retry.');
  }
  return data.data as ProposalInterestResult;
}

async function friendlyFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  if (error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { error?: string };
      if (body.error) return body.error;
    } catch {
      // Keep backend diagnostics private.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The server could not save this interest. Please retry or contact the configured support channel.';
}
