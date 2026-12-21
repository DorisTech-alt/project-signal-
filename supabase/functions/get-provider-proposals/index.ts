import { authenticateRequest, handleError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    // Identity comes from the verified JWT, never from a client-supplied user ID.
    await parseJsonObject(req);
    const { data, error } = await admin.rpc('get_provider_proposals', { p_provider_user_id: user.id });
    if (error) throw new Error(error.message);
    return jsonResponse({ data: Array.isArray(data) ? data : [] }, 200, req);
  } catch (error) {
    return handleError(error, req);
  }
});
