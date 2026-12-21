import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.reportId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.reportId)) throw new HttpError(400, 'A valid report id is required.');
    if (!['reviewing', 'resolved', 'dismissed'].includes(String(body.decision))) throw new HttpError(400, 'Choose reviewing, resolved or dismissed.');
    if (typeof body.reason !== 'string' || body.reason.trim().length < 4 || body.reason.length > 1200) throw new HttpError(400, 'Provide a reason between 4 and 1200 characters.');
    const { data, error } = await admin.rpc('review_report', {
      p_actor_user_id: user.id, p_report_id: body.reportId, p_decision: body.decision, p_reason: body.reason.trim(),
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
