import { supabase } from '../lib/supabase';

export type ReportTargetType = 'need' | 'provider' | 'proposal' | 'pilot' | 'service_listing' | 'community' | 'community_post' | 'news_article' | 'earning_campaign' | 'crypto_campaign' | 'social_post' | 'social_comment';
export type ReportReasonCode = 'privacy' | 'misleading_terms' | 'harassment' | 'safety' | 'spam' | 'other';

export type ReportSubmission = {
  targetType: ReportTargetType;
  targetId: string;
  reasonCode: ReportReasonCode;
  details?: string;
};

export type ReportSubmissionResult = {
  report_id: string;
  status: 'open';
  case_id: string;
};

/**
 * Submit only against an actual target ID from an approved, live public feed.
 * Keep the same idempotency key when retrying one logical submission.
 */
export async function submitReport(input: ReportSubmission, idempotencyKey = crypto.randomUUID() as string): Promise<ReportSubmissionResult> {
  if (!supabase) throw new Error('Online services are currently unavailable.');
  if (!/^[0-9a-f-]{36}$/i.test(input.targetId)) throw new Error('A valid report target id is required.');
  const { data, error } = await supabase.functions.invoke('submit-report', {
    body: { ...input, details: input.details?.trim() ?? '' },
    headers: { 'x-idempotency-key': idempotencyKey },
  });
  if (error) throw new Error(await friendlyFunctionError(error));
  if (!data?.persisted || !data?.data?.report_id) throw new Error('The server did not confirm that the report was saved. Please retry.');
  return data.data as ReportSubmissionResult;
}

async function friendlyFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  if (error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { error?: string };
      if (body.error) return body.error;
    } catch {
      // Keep backend diagnostics private; show the user a safe fallback.
    }
  }
  if (/failed to fetch|fetch failed/i.test(error.message)) return 'Connection failed. Check your internet connection and try again.';
  return 'The server could not complete this report. Please retry or contact the configured support channel.';
}
