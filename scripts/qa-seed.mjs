// Owner-run QA seed application. Requires a Supabase Management API access
// token and is never imported by the app or bundled into an APK.
//
// Usage:
//   deno run --allow-env --allow-net --allow-read scripts/qa-seed.mjs \
//     --apply --email qa@example.com [--skip-images]
//
// Environment:
//   SUPABASE_ACCESS_TOKEN      Management API token (required).
//   SUPABASE_PROJECT_REF       Project ref or full Supabase URL (required).
//   SUPABASE_SERVICE_ROLE_KEY  Optional. When present (and --skip-images is
//                              not set), generated placeholder images are
//                              uploaded to the private app-photos bucket so
//                              the seeded social post and news story show a
//                              real photo. Operators may replace the objects
//                              at the same paths with approved imagery.
//
// The seed is idempotent: repeated runs never duplicate rows. It creates no
// payout requests and no paid purchases; see docs/QA-SEED.md.

const { deflateSync } = await import('node:zlib');

const args = Deno.args;
const has = flag => args.includes(flag);
const valueOf = flag => {
  const index = args.indexOf(flag);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : '';
};

if (!has('--apply')) {
  console.error('Refusing to run without --apply. This script writes QA sample content to the connected project. See docs/QA-SEED.md.');
  Deno.exit(1);
}
const email = valueOf('--email').trim();
if (!/^[^\s@']+@[^\s@']+\.[^\s@']{2,}$/.test(email) || email.length > 254) {
  console.error('Provide the QA account email with --email <email>. The account should already exist; if it does not, the script creates a confirmed non-password sample login for it.');
  Deno.exit(1);
}

const token = Deno.env.get('SUPABASE_ACCESS_TOKEN');
const projectRefInput = Deno.env.get('SUPABASE_PROJECT_REF');
let projectRef = projectRefInput;
if (typeof projectRef === 'string' && /^https?:\/\//i.test(projectRef)) {
  try {
    const match = new URL(projectRef).hostname.match(/^([a-z0-9]{20})\.supabase\.co$/i);
    if (match) projectRef = match[1].toLowerCase();
  } catch { /* Keep the invalid value for the check below. */ }
}
if (!token || !projectRef || !/^[a-z0-9]{20}$/.test(projectRef)) {
  console.error('Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF (project ref or Supabase URL).');
  Deno.exit(1);
}
const projectUrl = /^https?:\/\//i.test(projectRefInput ?? '') ? projectRefInput.replace(/\/$/, '') : `https://${projectRef}.supabase.co`;

const query = async sql => {
  const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Supabase database request failed (HTTP ${response.status}). Check project access; private server responses are not printed.`);
  const result = await response.json();
  if (!Array.isArray(result)) throw new Error('Unexpected database response.');
  return result;
};
const quote = value => `'${String(value).replace(/'/g, "''")}'`;

// ---------------------------------------------------------------------------
// Deterministic QA account id derived from the email, so repeated runs reuse
// the same account even when it has to be created.
// ---------------------------------------------------------------------------
const qaUserIdFromEmail = async value => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value.toLowerCase())));
  const hex = [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
};

// ---------------------------------------------------------------------------
// Minimal dependency-free PNG writer (RGB gradient) for placeholder photos.
// ---------------------------------------------------------------------------
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
const crc32 = bytes => {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, data.length);
  const typeBytes = new Uint8Array([...type].map(character => character.charCodeAt(0)));
  const body = new Uint8Array([...typeBytes, ...data]);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));
  const out = new Uint8Array(length.length + typeBytes.length + data.length + crc.length);
  out.set(length, 0); out.set(typeBytes, 4); out.set(data, 8); out.set(crc, 8 + data.length);
  return out;
};
const placeholderPng = (width, height, from, to) => {
  const raw = new Uint8Array(height * (1 + width * 3));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    raw[offset++] = 0;
    for (let x = 0; x < width; x++) {
      const mix = (x / width + y / height) / 2;
      raw[offset++] = Math.round(from[0] + (to[0] - from[0]) * mix);
      raw[offset++] = Math.round(from[1] + (to[1] - from[1]) * mix);
      raw[offset++] = Math.round(from[2] + (to[2] - from[2]) * mix);
    }
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width); view.setUint32(4, height);
  ihdr[8] = 8; ihdr[9] = 2;
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) { out.set(part, cursor); cursor += part.length; }
  return out;
};

const uploadPlaceholder = async (objectPath, png) => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey) return null;
  const response = await fetch(`${projectUrl}/storage/v1/object/app-photos/${objectPath}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'content-type': 'image/png',
      'x-upsert': 'true',
    },
    body: png,
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    console.warn(`Warning: image upload for ${objectPath} failed (HTTP ${response.status}); seeding text-only content. Retry with SUPABASE_SERVICE_ROLE_KEY set to attach photos.`);
    return null;
  }
  console.log(`Uploaded ${objectPath} (${png.length} bytes) to the private app-photos bucket.`);
  return png.length;
};

// ---------------------------------------------------------------------------
// Resolve (or create) the QA account.
// ---------------------------------------------------------------------------
const existing = await query(`select id::text as id from auth.users where lower(email)=lower(${quote(email)}) limit 1`);
let qaUserId = existing[0]?.id;
let created = false;
if (!qaUserId) {
  qaUserId = await qaUserIdFromEmail(email);
  const displayName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase()).slice(0, 80) || 'QA Tester';
  await query(`begin;
insert into auth.users(id,email,encrypted_password,raw_user_meta_data,email_confirmed_at)
values(${quote(qaUserId)},${quote(email)},'!',jsonb_build_object('display_name',${quote(displayName)}),now())
on conflict (id) do nothing;
update public.profiles set display_name=coalesce(nullif(btrim(display_name),''),${quote(displayName)}),account_setup_completed=true,adult_verified_at=coalesce(adult_verified_at,now()),country='Nigeria' where id=${quote(qaUserId)};
commit;`);
  created = true;
  console.log(`Created confirmed QA sample account for ${email} (non-password login; sign in is not possible with this seed).`);
} else {
  console.log(`Attached to existing QA account for ${email}.`);
}
if (created) console.log('Note: the seeded account uses a reserved password placeholder, so it cannot sign in with a password. Use an existing QA account email for device-verified sign-in testing.');

// ---------------------------------------------------------------------------
// Optional placeholder photos.
// ---------------------------------------------------------------------------
const socialObjectPath = 'qa-seed/social-sample-post.png';
const newsObjectPath = 'qa-seed/news-sample-photo.png';
let socialMediaSql = '';
let newsMediaSql = '';
if (!has('--skip-images')) {
  const socialSize = await uploadPlaceholder(socialObjectPath, placeholderPng(640, 480, [8, 127, 114], [21, 56, 73]));
  if (socialSize) {
    socialMediaSql = `insert into public.app_media(id,owner_id,purpose,object_path,mime_type,size_bytes,received_at)
values('7a000000-0000-4000-8000-000000000320','7a000000-0000-4000-8000-000000000002','social',${quote(socialObjectPath)},'image/png',${socialSize},now()-interval '2 days')
on conflict (id) do update set object_path=excluded.object_path,size_bytes=excluded.size_bytes,received_at=excluded.received_at;
update public.social_posts set media_id='7a000000-0000-4000-8000-000000000320' where id='7a000000-0000-4000-8000-000000000302';`;
  }
  const newsSize = await uploadPlaceholder(newsObjectPath, placeholderPng(640, 480, [184, 240, 216], [8, 127, 114]));
  if (newsSize) {
    newsMediaSql = `insert into public.app_media(id,owner_id,purpose,object_path,mime_type,size_bytes,received_at)
values('7a000000-0000-4000-8000-000000000321','7a000000-0000-4000-8000-000000000030','news',${quote(newsObjectPath)},'image/png',${newsSize},now()-interval '6 hours')
on conflict (id) do update set object_path=excluded.object_path,size_bytes=excluded.size_bytes,received_at=excluded.received_at;
update public.news_submissions set photo_id='7a000000-0000-4000-8000-000000000321' where id='7a000000-0000-4000-8000-000000000101';`;
  }
  if (!socialMediaSql && !newsMediaSql) console.warn('No photos uploaded; seeded posts and stories stay text-only.');
} else {
  console.log('Image upload skipped (--skip-images); seeded posts and stories stay text-only.');
}

// ---------------------------------------------------------------------------
// Apply the seed in one transaction, then print a scoped summary.
// ---------------------------------------------------------------------------
const template = await Deno.readTextFile(new URL('../supabase/seed/qa_seed.sql', import.meta.url));
if (!template.includes('__QA_USER_ID__')) throw new Error('QA seed template is missing the __QA_USER_ID__ placeholder.');
// The media markers are unique standalone comment lines (the template header
// never repeats them), so a plain token replacement is safe and works even
// when the final template line has no trailing newline.
const sql = template
  .replaceAll('__QA_USER_ID__', qaUserId)
  .replaceAll('-- __QA_MEDIA_SOCIAL__', socialMediaSql || '-- (social photo skipped)')
  .replaceAll('-- __QA_MEDIA_NEWS__', newsMediaSql || '-- (news photo skipped)');
if (sql.includes('__QA_USER_ID__') || sql.includes('__QA_MEDIA_')) {
  throw new Error('QA seed placeholders were not fully substituted. Review supabase/seed/qa_seed.sql before applying.');
}

await query(`begin;\n${sql}\ncommit;`);
console.log('QA seed applied in one transaction. Sample content is clearly labelled and uses reserved .invalid addresses.');

const summary = await query(`select
 (select count(*) from public.chat_threads where id::text like '7a000000%')::int as threads,
 (select count(*) from public.chat_messages where id::text like '7a000000%')::int as messages,
 (select count(*) from public.news_articles where id::text like '7a000000%')::int as news_articles,
 (select count(*) from public.service_listings where id::text like '7a000000%' and status='approved')::int as listings,
 (select count(*) from public.earning_campaigns where id::text like '7a000000%' and status='published')::int as campaigns,
 (select count(*) from public.need_groups where id::text like '7a000000%' and status='published')::int as need_groups,
 (select count(*) from public.social_posts where id::text like '7a000000%')::int as social_posts,
 (select count(*) from public.app_notifications where id::text like '7a000000%')::int as notifications,
 (select count(*) from public.sponsor_requests where id::text like '7a000000%' and status='fulfilled')::int as sponsor_showcase,
 (select count(*) from public.payout_requests)::int as payout_requests_total,
 (select count(*) from public.app_media where object_path like 'qa-seed/%')::int as qa_photos;`);
const row = summary[0] ?? {};
console.log(`Seeded rows: ${row.threads} chat threads, ${row.messages} messages, ${row.news_articles} news articles, ${row.listings} approved listings, ${row.campaigns} published tasks, ${row.need_groups} published need groups, ${row.social_posts} posts, ${row.notifications} notifications, ${row.sponsor_showcase} showcase entries, ${row.qa_photos} QA photos.`);
console.log(`Payout requests in the project: ${row.payout_requests_total} (the seed never creates withdrawal requests).`);

// Report the exact photo bindings so a missing object is visible immediately.
const bindings = await query(`select
 (select count(*) from public.app_media where object_path like 'qa-seed/%')::int as photos,
 (select media_id is not null from public.social_posts where id='7a000000-0000-4000-8000-000000000302')::int as social_bound,
 (select photo_id is not null from public.news_submissions where id='7a000000-0000-4000-8000-000000000101')::int as news_bound;`);
console.log(`Photo bindings: ${bindings[0]?.photos} QA photo rows, social post bound: ${Boolean(bindings[0]?.social_bound)}, news story bound: ${Boolean(bindings[0]?.news_bound)}.`);