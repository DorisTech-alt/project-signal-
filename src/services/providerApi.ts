import { supabase } from '../lib/supabase';

export type OwnedProviderProposal = {
  proposal_id: string;
  title: string;
  provider_label: string;
  expires_at: string;
  published_at: string;
};

/** Contact data is returned only after the server rechecks ownership, consent and live privacy gates. */
export type ConsentedContact = {
  email: string;
  phone: string | null;
  scope: 'email' | 'email_and_phone';
  consent_expires_at: string;
};

export async function fetchOwnedProviderProposals(): Promise<OwnedProviderProposal[]> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { data, error } = await supabase.functions.invoke('get-provider-proposals', { body: {} });
  if (error) throw new Error(await safeFunctionError(error));
  const proposals = data?.data;
  if (!Array.isArray(proposals)) throw new Error('The server did not return a valid provider proposal list.');
  return proposals.filter((item: unknown): item is OwnedProviderProposal => {
    if (!item || typeof item !== 'object') return false;
    const row = item as Record<string, unknown>;
    return typeof row.proposal_id === 'string'
      && typeof row.title === 'string'
      && typeof row.provider_label === 'string'
      && typeof row.expires_at === 'string'
      && typeof row.published_at === 'string';
  });
}

/** Does not persist or locally cache the returned contact details. */
export async function getConsentedContact(proposalId: string): Promise<ConsentedContact> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) throw new Error('A valid proposal id is required.');
  const { data, error } = await supabase.functions.invoke('get-consented-contact', { body: { proposalId } });
  if (error) throw new Error(await safeFunctionError(error));
  const contact = data?.data;
  if (!contact || typeof contact.email !== 'string'
      || !['email', 'email_and_phone'].includes(contact.scope)
      || typeof contact.consent_expires_at !== 'string') {
    throw new Error('No valid consent was available. No contact details were returned.');
  }
  return {
    email: contact.email,
    phone: typeof contact.phone === 'string' ? contact.phone : null,
    scope: contact.scope,
    consent_expires_at: contact.consent_expires_at,
  };
}

async function safeFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  if (error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { error?: string };
      if (body.error) {
        if (/current consent authorising this contact access/i.test(body.error)) {
          return 'No valid consent was available for this proposal, or it is no longer eligible. No contact details were returned.';
        }
        return body.error;
      }
    } catch {
      // Never show raw backend diagnostics to a provider.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The provider request could not be completed. No contact details were displayed.';
}
