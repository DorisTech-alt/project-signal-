import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';

const deletionBlockers = [
  ['reward_ledger', 'user_id'],
  ['payout_requests', 'user_id'],
  ['earning_campaigns', 'sponsor_id'],
  ['crypto_campaigns', 'created_by'],
  ['crypto_campaigns', 'reviewed_by'],
  ['moderation_actions', 'actor_id'],
  ['news_articles', 'published_by'],
  ['news_article_revisions', 'actor_id'],
  ['account_restrictions', 'reviewed_by'],
  ['account_verification_events', 'reviewed_by'],
  ['kyc_applications', 'reviewed_by'],
  ['student_verifications', 'reviewed_by'],
] as const;

async function hasRestrictedHistory(admin: any, userId: string): Promise<boolean> {
  for (const [table, column] of deletionBlockers) {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(column, userId);
    if (error) throw new Error('Account deletion preflight failed.');
    if ((count ?? 0) > 0) return true;
  }

  const { data: ownedNeeds, error: needsError } = await admin
    .from('needs').select('id').eq('author_id', userId);
  if (needsError) throw new Error('Account deletion preflight failed.');
  const needIds = (ownedNeeds ?? []).map((row: { id: string }) => row.id);
  if (needIds.length) {
    for (const table of ['moderation_cases', 'moderation_appeals']) {
      const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).in('need_id', needIds);
      if (error) throw new Error('Account deletion preflight failed.');
      if ((count ?? 0) > 0) return true;
    }
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.emailConfirmation !== 'string'
      || body.emailConfirmation.trim().toLocaleLowerCase() !== (user.email ?? '').toLocaleLowerCase()) {
      throw new HttpError(400, 'The email confirmation does not match this account.');
    }

    // Preserve regulated financial and staff audit records. Accounts with these
    // restricted references must be handled by support before permanent removal.
    if (await hasRestrictedHistory(admin, user.id)) {
      throw new HttpError(409, 'Account deletion requires support review.');
    }

    const authorization = req.headers.get('Authorization') ?? '';
    const accessToken = authorization.slice('Bearer '.length).trim();
    const { error: revokeError } = await admin.auth.admin.signOut(accessToken, 'global');
    if (revokeError) throw new Error('Could not revoke account sessions.');

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error('Could not delete account.');
    return jsonResponse({ deleted: true }, 200, req);
  } catch (error) {
    return handleError(error, req);
  }
});
