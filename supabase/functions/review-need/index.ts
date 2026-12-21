import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.needId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.needId)) throw new HttpError(400, 'A valid need id is required.');
    if (!['approve', 'reject'].includes(String(body.decision))) throw new HttpError(400, 'Choose approve or reject.');
    if (typeof body.reason !== 'string' || body.reason.trim().length < 4 || body.reason.length > 1200) throw new HttpError(400, 'Provide a reason between 4 and 1200 characters.');
    const { data, error } = await admin.rpc('review_need', { p_actor_user_id: user.id, p_need_id: body.needId, p_decision: body.decision, p_reason: body.reason.trim() });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
