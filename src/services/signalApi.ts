import { supabase } from '../lib/supabase';

export type NeedSubmission = {
  title: string;
  description: string;
  area: string;
  category: string;
  budgetMin: string;
  budgetMax: string;
  timing: string;
  over18: true;
};

export type NeedSubmissionResult = {
  id: string;
  status: 'pending';
  created_at: string;
};

export async function fetchNeedCategories(): Promise<string[]> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { data, error } = await supabase.functions.invoke('need-categories');
  if (error || !Array.isArray(data?.categories)) throw new Error('Categories could not be loaded.');
  return data.categories.filter((item: unknown): item is string => typeof item === 'string');
}

export async function submitNeed(input: NeedSubmission, idempotencyKey = crypto.randomUUID() as string): Promise<NeedSubmissionResult> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { data, error } = await supabase.functions.invoke('submit-need', {
    body: input,
    headers: { 'x-idempotency-key': idempotencyKey },
  });
  if (error) throw new Error(await friendlyFunctionError(error));
  if (!data?.persisted || !data?.data?.id) throw new Error('The server did not confirm a saved submission. Please retry.');
  return data.data as NeedSubmissionResult;
}

export async function closeNeed(needId: string): Promise<void> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  const { error } = await supabase.functions.invoke('close-need', { body: { needId } });
  if (error) throw new Error(await friendlyFunctionError(error));
}

async function friendlyFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  const context = error.context;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: string };
      if (body.error) return body.error;
    } catch {
      // Fall through to the generic message; do not display infrastructure diagnostics.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The server could not complete this operation. Please retry or contact the configured support channel.';
}
