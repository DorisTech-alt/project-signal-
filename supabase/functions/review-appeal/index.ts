import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.appealId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.appealId)) throw new HttpError(400, 'A valid appeal id is required.');
    if (!['upheld', 'reversed'].includes(String(body.decision))) throw new HttpError(400, 'Choose upheld or reversed.');
    if (typeof body.reason !== 'string' || body.reason.trim().length < 4 || body.reason.length > 1200) throw new HttpError(400, 'Provide a decision reason between 4 and 1200 characters.');
    const { data, error } = await admin.rpc('review_appeal', { p_actor_user_id: user.id, p_appeal_id: body.appealId, p_decision: body.decision, p_reason: body.reason.trim() });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
