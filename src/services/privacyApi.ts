import { supabase } from '../lib/supabase';

export type PrivacyRequestType = 'access' | 'correction' | 'deletion';
export type PrivacyRequestStatus = 'received' | 'reviewing' | 'completed' | 'declined_with_reason';
export type PrivacyRequest = {
  id: string;
  request_type: PrivacyRequestType;
  details: string | null;
  status: PrivacyRequestStatus;
  created_at: string;
  updated_at: string;
};
export type PrivacyRequestResult = {
  id: string;
  request_type: PrivacyRequestType;
  status: 'received';
  created_at: string;
};

/** The query is constrained again by privacy_requests_select_own RLS. */
export async function fetchMyPrivacyRequests(): Promise<PrivacyRequest[]> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { data, error } = await supabase
    .from('privacy_requests')
    .select('id, request_type, details, status, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error('Your privacy requests could not be loaded.');
  return (data ?? []) as PrivacyRequest[];
}

/** Create a privacy request through the authenticated, idempotent Edge Function. */
export async function submitPrivacyRequest(input: { requestType: PrivacyRequestType; details: string }, idempotencyKey: string): Promise<PrivacyRequestResult> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!['access', 'correction', 'deletion'].includes(input.requestType)) throw new Error('Choose a valid privacy request type.');
  const details = input.details.trim();
  if (details.length > 2000) throw new Error('Request details must be 2000 characters or fewer.');
  if (input.requestType === 'correction' && details.length < 5) throw new Error('Briefly explain what information needs correction.');
  const { data, error } = await supabase.functions.invoke('submit-privacy-request', {
    body: { requestType: input.requestType, details },
    headers: { 'x-idempotency-key': idempotencyKey },
  });
  if (error) throw new Error(await safeFunctionError(error));
  if (!data?.persisted || !data?.data?.id || data.data.status !== 'received') {
    throw new Error('The server did not confirm the privacy request. Retry using the same form to avoid duplicate requests.');
  }
  return data.data as PrivacyRequestResult;
}

async function safeFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  if (error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { error?: string };
      if (body.error) return body.error;
    } catch {
      // Do not show raw backend diagnostics.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The privacy request could not be completed. Please retry or contact the configured support channel.';
}
