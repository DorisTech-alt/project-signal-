import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    const limit = body.limit === undefined ? 50 : Number(body.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError(400, 'Audit page size must be between 1 and 100.');
    const { data, error } = await admin.rpc('read_audit_events', { p_actor_user_id: user.id, p_limit: limit });
    if (error) throw new Error(error.message);
    return jsonResponse({ data, auditReadRecorded: true }, 200, req);
  } catch (error) { return handleError(error, req); }
});
