import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.118.0';

// Native app origins only. Add deployed web origins through APP_ALLOWED_ORIGINS.
export const defaultAllowedOrigins = ['https://localhost', 'capacitor://localhost'];
export function corsHeadersFor(req?: Request): Record<string, string> {
  const allowed = (Deno.env.get('APP_ALLOWED_ORIGINS') ?? defaultAllowedOrigins.join(','))
    .split(',').map(value => value.trim()).filter(Boolean);
  const origin = req?.headers.get('Origin') ?? '';
  return {
    ...(allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-idempotency-key, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers': 'Retry-After',
    'Vary': 'Origin',
  };
}

export function jsonResponse(body: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(body), { status, headers: {
    ...corsHeadersFor(req),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing required server environment: ${name}`);
  return value;
}

function firstKeyFromMap(name: string): string | null {
  const raw = Deno.env.get(name);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.default === 'string') return parsed.default;
    const first = Object.values(parsed).find((value) => typeof value === 'string');
    return typeof first === 'string' ? first : null;
  } catch {
    return null;
  }
}

export function getSupabaseClients(authorization: string) {
  const url = requiredEnv('SUPABASE_URL');
  const publishableKey = firstKeyFromMap('SUPABASE_PUBLISHABLE_KEYS')
    ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
    ?? Deno.env.get('SUPABASE_ANON_KEY');
  const secretKey = firstKeyFromMap('SUPABASE_SECRET_KEYS')
    ?? Deno.env.get('SUPABASE_SECRET_KEY')
    ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!publishableKey) throw new Error('Missing Supabase publishable/anon key for caller verification.');
  if (!secretKey) throw new Error('Missing server-only Supabase secret/service-role key.');

  const caller: SupabaseClient = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  });
  const admin: SupabaseClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { caller, admin };
}

export async function authenticateRequest(req: Request): Promise<{ user: User; admin: SupabaseClient; caller: SupabaseClient; roles: string[]; aal: string }> {
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'Sign in to continue.');
  const { caller, admin } = getSupabaseClients(authorization);
  const accessToken = authorization.slice('Bearer '.length).trim();
  const { data, error } = await caller.auth.getUser(accessToken);
  if (error || !data.user) throw new HttpError(401, 'Your session is invalid or expired. Sign in again.');
  // Only interpret claims after the Auth server has verified this exact token.
  let claims: { session_id?: string; aal?: string };
  try { claims = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); }
  catch { throw new HttpError(401, 'Your session is invalid. Sign in again.'); }
  if (!claims.session_id || !/^[0-9a-f-]{36}$/i.test(claims.session_id)) throw new HttpError(401, 'Sign in again to create an active session.');
  const { data: access, error: accessError } = await admin.rpc('get_api_access', { p_user_id: data.user.id, p_session_id: claims.session_id });
  if (accessError) throw new HttpError(503, 'Account access could not be verified. Please try again.');
  if (!access?.active) throw new HttpError(access?.reason === 'suspended' ? 403 : 401, access?.reason === 'suspended' ? 'This account is suspended. Contact the support team.' : 'Your session has ended or your email is unconfirmed. Sign in again.');
  await consumeLimit(admin, `user:${data.user.id}`, 'api:user');
  const endpoint = new URL(req.url).pathname.split('/').pop() ?? '';
  const roles: string[] = Array.isArray(access.roles) ? access.roles : [];
  const aal = claims.aal === 'aal2' && access.aal === 'aal2' ? 'aal2' : 'aal1';
  if (/^(review-|get-(moderation|appeal|report)-queue$|read-audit-log$)/.test(endpoint)) {
    requireStaffSession(roles, aal);
    await consumeLimit(admin, `user:${data.user.id}`, 'api:admin');
  } else if (!endpoint.startsWith('get-') && endpoint !== 'public-feed' && endpoint !== 'product-api') {
    await consumeLimit(admin, `user:${data.user.id}`, 'api:write');
  }
  return { user: data.user, admin, caller, roles, aal };
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string, public readonly retryAfter?: number) {
    super(message);
    this.name = 'HttpError';
  }
}

export function handleError(error: unknown, req?: Request): Response {
  if (error instanceof HttpError) {
    const response = jsonResponse({ error: error.message }, error.status, req);
    if (error.retryAfter) response.headers.set('Retry-After', String(error.retryAfter));
    return response;
  }
  const message = error instanceof Error ? error.message : '';
  // Deliberately do not echo SQL, stack traces, provider details, or private payloads to clients.
  if (message.includes('idempotency_key_reused_with_different_payload')) {
    return jsonResponse({ error: 'This request key was already used with different content. Start a new submission.' }, 409, req);
  }
  if (message.includes('terms_review_interest_required')) {
    return jsonResponse({ error: 'Review the proposal terms before sharing contact details.' }, 409, req);
  }
  if (message.includes('active_consent_already_exists')) {
    return jsonResponse({ error: 'An active consent already exists for this proposal. Revoke it before changing its scope.' }, 409, req);
  }
  if (message.includes('email_contact_not_configured')) {
    return jsonResponse({ error: 'Add the email address you want to share in private contact settings before granting access. Your sign-in email is not shared automatically.' }, 409, req);
  }
  if (message.includes('phone_contact_not_configured')) {
    return jsonResponse({ error: 'Add a contact phone number in your private contact settings before granting email-and-phone access.' }, 409, req);
  }
  if (message.includes('contact_email_unavailable')) {
    return jsonResponse({ error: 'The consented contact email is unavailable. Ask the requester to update their private contact settings before access is retried.' }, 409, req);
  }
  if (message.includes('contact_phone_unavailable')) {
    return jsonResponse({ error: 'The consented contact phone number is unavailable. Ask the requester to update their private contact settings before access is retried.' }, 409, req);
  }
  if (message.includes('active_contact_consent_not_found')) {
    return jsonResponse({ error: 'There is no current consent authorising this contact access.' }, 403, req);
  }
  if (message.includes('proposal_not_available')) return jsonResponse({ error: 'This proposal is no longer available.' }, 404, req);
  if (message.includes('need_not_found')) return jsonResponse({ error: 'Need not found or you do not have permission to close it.' }, 404, req);
  if (message.includes('submission_rate_limited')) return jsonResponse({ error: 'Too many submissions. Please try again later.' }, 429, req);
  if (message.includes('report_rate_limited')) return jsonResponse({ error: 'Too many reports in a short period. Please try again later.' }, 429, req);
  if (message.includes('privacy_request_rate_limited')) return jsonResponse({ error: 'Too many privacy requests in a short period. Please try again later.' }, 429, req);
  if (message.includes('report_target_not_available')) return jsonResponse({ error: 'This item is no longer available to report.' }, 404, req);
  if (message.includes('report_not_pending')) return jsonResponse({ error: 'This report has already been reviewed or is no longer available.' }, 409, req);
  if (message.includes('privacy_correction_details_required')) return jsonResponse({ error: 'Briefly explain what information needs correction.' }, 400, req);
  if (message.includes('moderation_role_required')) return jsonResponse({ error: 'This account is not authorised for moderation duties.' }, 403, req);
  if (message.includes('need_not_editable')) return jsonResponse({ error: 'Only pending needs can be edited. You may close an eligible need instead.' }, 409, req);
  if (message.includes('appeal_window_closed_or_need_not_eligible')) return jsonResponse({ error: 'This decision is not eligible for an appeal, or the appeal window has closed.' }, 409, req);
  if (message.includes('appeal_not_pending')) return jsonResponse({ error: 'This appeal has already been reviewed or is no longer available.' }, 409, req);
  if (message.includes('duplicate key value violates unique constraint') && message.includes('moderation_appeals')) return jsonResponse({ error: 'Only one appeal may be submitted for this decision.' }, 409, req);
  return jsonResponse({ error: 'The request could not be completed. Please try again or contact support.' }, 500, req);
}

export function isOptions(req: Request): boolean {
  return req.method === 'OPTIONS';
}

export function requirePost(req: Request): void {
  const origin = req.headers.get('Origin');
  if (origin && !corsHeadersFor(req)['Access-Control-Allow-Origin']) throw new HttpError(403, 'This origin is not allowed.');
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST for this operation.');
}

export async function sha256(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function parseJsonObject(req: Request): Promise<Record<string, unknown>> {
  // Bound streamed bytes before allocating the complete request body.
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 16_000) { await reader.cancel(); throw new HttpError(413, 'Request is too large.'); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
  }
  const joined = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  const bodyText = new TextDecoder().decode(joined);
  let payload: unknown;
  try { payload = JSON.parse(bodyText); } catch { throw new HttpError(400, 'Request body must be valid JSON.'); }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new HttpError(400, 'Request body must be an object.');
  return payload as Record<string, unknown>;
}

export function requireStudentReviewerAccess(roles: string[], aal: string): void {
  if (!roles.some(role => ['admin', 'support'].includes(role))) {
    throw new HttpError(403, 'Student reviewer access is required.');
  }
  if (aal !== 'aal2') {
    throw new HttpError(403, 'Verify your authenticator code before reviewing student records.');
  }
}
export function requireStaffSession(roles: string[], aal: string): void {
  if (!roles.some(role => ['admin','moderator','editor','community_moderator','campaign_reviewer','finance_reviewer','support'].includes(role))) throw new HttpError(403, 'Staff access is required.');
  if (aal !== 'aal2') throw new HttpError(403, 'Verify your authenticator code in Account security before opening staff tools.');
}
export async function consumeLimit(admin: SupabaseClient, subject: string, scope: string): Promise<void> {
  const { data, error } = await admin.rpc('consume_api_limit', { p_subject: subject, p_scope: scope });
  if (error || !data) throw new HttpError(503, 'The request limit could not be checked. Please try again.');
  if (!data.allowed) throw new HttpError(429, 'Too many requests. Please wait and try again.', Math.max(1, Number(data.retry_after) || 60));
}
export function configuredPublishableKeys(): string[] {
  return [firstKeyFromMap('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_PUBLISHABLE_KEY'), Deno.env.get('SUPABASE_ANON_KEY')].filter((key): key is string => Boolean(key));
}
