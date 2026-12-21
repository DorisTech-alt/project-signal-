import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.needId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.needId)) throw new HttpError(400, 'A valid need id is required.');
    const { data, error } = await admin.rpc('close_need', { p_user_id: user.id, p_need_id: body.needId });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
