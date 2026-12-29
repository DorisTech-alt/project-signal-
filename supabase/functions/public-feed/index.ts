import { authenticateRequest, configuredPublishableKeys, consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';

const memberFallback = 'Project Signal member';
async function signedAvatar(admin: any, row: { avatar_url?: string | null; photo_object_path?: string | null }) {
  try {
    if (row.avatar_url) {
      const signed = await admin.storage.from('profile-photos').createSignedUrl(row.avatar_url, 120);
      if (!signed.error && signed.data?.signedUrl) return signed.data.signedUrl;
    }
    if (row.photo_object_path) {
      const signed = await admin.storage.from('app-photos').createSignedUrl(row.photo_object_path, 120);
      if (!signed.error && signed.data?.signedUrl) return signed.data.signedUrl;
    }
  } catch { /* Avatars are optional enrichment. */ }
  return null;
}
async function enrichCommunityPosts(admin: any, rows: unknown) {
  const posts = Array.isArray(rows) ? rows : [];
  if (!posts.length) return posts;
  const postIds = posts.map((post: any) => post?.id).filter((id: unknown): id is string => typeof id === 'string');
  const authors = new Map<string, string>();
  if (postIds.length) {
    try {
      const lookup = await admin.from('community_posts').select('id,author_id').in('id', postIds);
      for (const row of Array.isArray(lookup?.data) ? lookup.data : []) {
        if (typeof row?.id === 'string' && typeof row?.author_id === 'string') authors.set(row.id, row.author_id);
      }
    } catch { /* Fall back to names already returned by the view. */ }
  }
  const profileIds = Array.from(new Set(Array.from(authors.values())));
  const directory = new Map<string, { display_name: string; avatar_url: string | null }>();
  if (profileIds.length) {
    try {
      const result = await admin.from('profiles').select('id,display_name,avatar_url,photo_object_path').in('id', profileIds);
      const profiles = Array.isArray(result?.data) ? result.data : [];
      await Promise.all(profiles.map(async (row: any) => {
        const name = typeof row.display_name === 'string' ? row.display_name.trim() : '';
        directory.set(row.id, { display_name: name || memberFallback, avatar_url: await signedAvatar(admin, row) });
      }));
    } catch { /* Neutral names are safe when profiles cannot be read. */ }
  }
  return posts.map((post: any) => {
    const authorId = typeof post?.id === 'string' ? authors.get(post.id) : undefined;
    const profile = authorId ? directory.get(authorId) : undefined;
    const rawName = typeof post?.author_name === 'string' ? post.author_name.trim() : '';
    const looksLikeId = /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(rawName) || /^member\s+[0-9a-f]/i.test(rawName);
    const authorName = profile?.display_name ?? (rawName && rawName !== 'Member' && !looksLikeId ? rawName : memberFallback);
    return { ...post, author_name: authorName, author_avatar_url: profile?.avatar_url ?? null };
  });
}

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
    const enriched = body.feed === 'community_post_feed' && Array.isArray(data) ? await enrichCommunityPosts(admin, data) : data;
    return jsonResponse({ data:enriched },200,req);
  } catch(error) { return handleError(error,req); }
});
