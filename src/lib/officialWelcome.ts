// The official welcome post is seeded by migration 20261227010000 with fixed
// identifiers and deliberately has no media. Only a row matching all three
// markers is treated as the official post, so user-authored content can never
// inherit official branding, fallback art or ownership exemptions.
export const OFFICIAL_AUTHOR_ID = '5f000000-0000-4000-8000-000000000001';
export const OFFICIAL_WELCOME_POST_ID = '5f000000-0000-4000-8000-000000000002';

export function isOfficialWelcomePost(post: { id?: string | null; author_id?: string | null; media_id?: string | null } | null | undefined): boolean {
  if (!post) return false;
  return post.id === OFFICIAL_WELCOME_POST_ID
    && post.author_id === OFFICIAL_AUTHOR_ID
    && !post.media_id;
}