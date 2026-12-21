import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.needId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.needId)) throw new HttpError(400, 'A valid need id is required.');
    if (typeof body.message !== 'string' || body.message.trim().length < 20 || body.message.trim().length > 1200) throw new HttpError(400, 'An appeal must be 20–1200 characters.');
    const { data, error } = await admin.rpc('submit_need_appeal', { p_user_id: user.id, p_need_id: body.needId, p_appeal_text: body.message.trim() });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
