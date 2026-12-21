import { authenticateRequest, configuredPublishableKeys, consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const keys = configuredPublishableKeys();
    const apiKey = req.headers.get('apikey') ?? '';
    if (!keys.includes(apiKey)) throw new HttpError(401, 'A valid app key is required.');
    let { admin } = getSupabaseClients('');
    let userId: string | null = null;
    const authorization = req.headers.get('Authorization') ?? '';
    const token = authorization.replace(/^Bearer /,'');
    if (token && !keys.includes(token)) {
      const authenticated = await authenticateRequest(req);
      admin = authenticated.admin; userId = authenticated.user.id;
    }
    await consumeLimit(admin, 'global', 'feed:public');
    const hint = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const subject = userId ? `user:${userId}` : `visitor:${await sha256(hint)}`;
    await consumeLimit(admin, subject, 'feed:visitor');
    const body = await parseJsonObject(req);
    if (typeof body.feed !== 'string' || body.feed.length > 60) throw new HttpError(400, 'Choose a valid feed.');
    if (body.limit != null && (!Number.isInteger(body.limit) || Number(body.limit)<1 || Number(body.limit)>100)) throw new HttpError(400, 'Limit must be from 1 to 100.');
    const { data, error } = await admin.rpc('read_app_feed', { p_feed:body.feed,p_user_id:userId,p_limit:body.limit ?? 50 });
    if (error) throw new HttpError(error.code === '42501' ? 403 : 400, 'This feed is unavailable or requires sign-in.');
    return jsonResponse({ data },200,req);
  } catch(error) { return handleError(error,req); }
});
