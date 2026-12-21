import { supabase } from '../lib/supabase';

export type ContactScope = 'email' | 'email_and_phone';
export type PrivateContactDetails = {
  email_for_contact: string;
  phone_for_contact: string;
};
export type ContactConsentStatus = {
  active: boolean;
  scope?: ContactScope;
  purpose?: 'discuss_proposal';
  expires_at?: string;
  granted_at?: string;
};
export type ContactConsentMutation = {
  active: boolean;
  revoked?: boolean;
  expires_at?: string;
};

async function currentUserId(): Promise<string> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Sign in to manage contact settings.');
  return data.user.id;
}

/** The contact email is deliberately separate from the account login email. */
export async function readPrivateContactDetails(): Promise<PrivateContactDetails> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('private_contact_details')
    .select('email_for_contact, phone_for_contact')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error('Private contact settings could not be loaded.');
  return {
    email_for_contact: data?.email_for_contact ?? '',
    phone_for_contact: data?.phone_for_contact ?? '',
  };
}

/** RLS limits this upsert to the signed-in user's own row. */
export async function savePrivateContactDetails(input: PrivateContactDetails): Promise<void> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const userId = await currentUserId();
  const email = input.email_for_contact.trim();
  const phone = input.phone_for_contact.trim();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
    throw new Error('Enter the email address you explicitly want to share.');
  }
  if (phone && (!/^[+0-9(). -]{7,32}$/.test(phone) || phone.replace(/\D/g,'').length < 7 || phone.replace(/\D/g,'').length > 15)) {
    throw new Error('Enter a valid contact phone number or leave it blank.');
  }
  const { error } = await supabase.from('private_contact_details').upsert({
    user_id: userId,
    email_for_contact: email || null,
    phone_for_contact: phone || null,
  }, { onConflict: 'user_id' });
  if (error) throw new Error('Private contact settings could not be saved. Check the email and phone formats.');
}

export async function getContactConsentStatus(proposalId: string): Promise<ContactConsentStatus> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) throw new Error('A valid proposal id is required.');
  const { data, error } = await supabase.functions.invoke('get-contact-consent-status', { body: { proposalId } });
  if (error) throw new Error(await friendlyFunctionError(error));
  if (typeof data?.data?.active !== 'boolean') throw new Error('The server did not return a contact-consent status.');
  return data.data as ContactConsentStatus;
}

export async function setContactConsent(input: { proposalId: string; grant: boolean; scope: ContactScope; expiryHours: number }): Promise<ContactConsentMutation> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!/^[0-9a-f-]{36}$/i.test(input.proposalId)) throw new Error('A valid proposal id is required.');
  if (input.grant && (!Number.isInteger(input.expiryHours) || input.expiryHours < 1 || input.expiryHours > 720)) {
    throw new Error('Consent expiry must be between 1 and 720 hours.');
  }
  const { data, error } = await supabase.functions.invoke('set-contact-consent', {
    body: { proposalId: input.proposalId, grant: input.grant, scope: input.scope, expiryHours: input.expiryHours },
  });
  if (error) throw new Error(await friendlyFunctionError(error));
  if (typeof data?.data?.active !== 'boolean') throw new Error('The server did not confirm the consent change. Please retry.');
  return data.data as ContactConsentMutation;
}

async function friendlyFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  if (error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { error?: string };
      if (body.error) return body.error;
    } catch {
      // Do not show internal server diagnostics.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The contact-consent operation could not be completed. Please retry.';
}
