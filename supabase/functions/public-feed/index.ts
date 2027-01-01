import { authenticateRequest, configuredPublishableKeys, consumeLimit, getSupabaseClients, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';

const memberFallback = 'Project Goke member';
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


async function enrichCommunityDirectory(admin: any, rows: unknown) {
  const communities = Array.isArray(rows) ? rows : [];
  if (!communities.length) return communities;
  const ids = communities.map((community: any) => community?.id).filter((id: unknown): id is string => typeof id === 'string');
  const counts = new Map<string, number>();
  if (ids.length) {
    try {
      const result = await admin.from('community_memberships').select('community_id').in('community_id', ids).eq('status', 'active');
      if (!result?.error) {
        for (const row of Array.isArray(result?.data) ? result.data : []) {
          if (typeof row?.community_id === 'string') counts.set(row.community_id, (counts.get(row.community_id) ?? 0) + 1);
        }
      }
    } catch { /* Member counts are optional enrichment. */ }
  }
  return communities.map((community: any) => ({
    ...community,
    member_count: typeof community?.id === 'string' && counts.has(community.id) ? counts.get(community.id)! : null,
  }));
}

async function blockedPeerIds(admin: any, userId: string) {
  const ids = new Set<string>();
  try {
    const result = await admin.from('user_blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
    for (const row of Array.isArray(result?.data) ? result.data : []) {
      const other = row?.blocker_id === userId ? row?.blocked_id : row?.blocker_id;
      if (typeof other === 'string' && other !== userId) ids.add(other);
    }
  } catch { /* Block filtering is best-effort; access checks still apply. */ }
  return ids;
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
    const limit = body.limit == null ? 50 : Number(body.limit);
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const rawAfter = body.after;
    if (rawAfter != null && rawAfter !== '' && (typeof rawAfter !== 'string' || !Number.isFinite(Date.parse(rawAfter)))) throw new HttpError(400, 'Invalid page cursor.');
    const after = typeof rawAfter === 'string' && rawAfter ? new Date(rawAfter).toISOString() : null;
    const afterId = body.afterId == null || body.afterId === '' ? null : String(body.afterId);
    if (afterId && !uuidPattern.test(afterId)) throw new HttpError(400, 'Invalid reference.');
    const communityId = body.communityId == null || body.communityId === '' ? null : String(body.communityId);
    if (communityId && !uuidPattern.test(communityId)) throw new HttpError(400, 'Invalid reference.');
    if (body.feed === 'community_post_feed' && (after || communityId)) {
      if (!userId) throw new HttpError(403, 'This feed is unavailable or requires sign-in.');
      const restriction = await admin.from('account_restrictions').select('user_id').eq('user_id', userId).eq('suspended', true).limit(1);
      if (restriction.error) throw new HttpError(503, 'This feed could not be loaded.');
      if (restriction.data?.length) throw new HttpError(403, 'This feed is unavailable or requires sign-in.');
      const memberships = await admin.from('community_memberships').select('community_id').eq('user_id', userId).eq('status', 'active');
      if (memberships.error) throw new HttpError(503, 'This feed could not be loaded.');
      const memberIds = Array.from(new Set((Array.isArray(memberships.data) ? memberships.data : []).map((row: any) => row?.community_id).filter((id: unknown): id is string => typeof id === 'string')));
      if (!memberIds.length) return jsonResponse({ data: [] }, 200, req);
      let communityQuery = admin.from('communities').select('id,slug').in('id', memberIds).eq('status', 'published');
      if (communityId) communityQuery = communityQuery.eq('id', communityId);
      const communities = await communityQuery;
      if (communities.error) throw new HttpError(503, 'This feed could not be loaded.');
      const communitySlugs = new Map<string, string>();
      for (const row of Array.isArray(communities.data) ? communities.data : []) {
        if (typeof row?.id === 'string' && typeof row?.slug === 'string') communitySlugs.set(row.id, row.slug);
      }
      if (!communitySlugs.size) return jsonResponse({ data: [] }, 200, req);
      const blocked = await blockedPeerIds(admin, userId);
      let postQuery = admin.from('community_posts').select('id,community_id,author_id,body,created_at').in('community_id', Array.from(communitySlugs.keys())).eq('status', 'published');
      if (afterId && after) postQuery = postQuery.or(`created_at.gt.${after},and(created_at.eq.${after},id.gt.${afterId})`);
      else if (after) postQuery = postQuery.gt('created_at', after);
      const posts = await postQuery.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
      if (posts.error) throw new HttpError(503, 'This feed could not be loaded.');
      const rows = (Array.isArray(posts.data) ? posts.data : []).filter((row: any) => !blocked.has(row.author_id)).map((row: any) => ({
        id: row.id,
        community_id: row.community_id,
        community_slug: communitySlugs.get(row.community_id) ?? '',
        author_name: null,
        is_own: row.author_id === userId,
        body: row.body,
        created_at: row.created_at,
      }));
      return jsonResponse({ data: await enrichCommunityPosts(admin, rows) }, 200, req);
    }
    const { data, error } = await admin.rpc('read_app_feed', { p_feed:body.feed,p_user_id:userId,p_limit:limit });
    if (error) throw new HttpError(error.code === '42501' ? 403 : 400, 'This feed is unavailable or requires sign-in.');
    let enriched = data;
    if (body.feed === 'community_post_feed' && Array.isArray(data)) enriched = await enrichCommunityPosts(admin, data);
    else if (body.feed === 'community_directory' && Array.isArray(data)) enriched = await enrichCommunityDirectory(admin, data);
    return jsonResponse({ data:enriched },200,req);
  } catch(error) { return handleError(error,req); }
});
