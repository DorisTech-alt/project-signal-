import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';

const targetTypes = new Set(['need', 'provider', 'proposal', 'pilot', 'service_listing', 'community', 'community_post', 'news_article', 'earning_campaign', 'crypto_campaign', 'social_post', 'social_comment']);
const reasonCodes = new Set(['privacy', 'misleading_terms', 'harassment', 'safety', 'spam', 'other']);

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.targetType !== 'string' || !targetTypes.has(body.targetType)) throw new HttpError(400, 'Choose a valid report target.');
    if (typeof body.targetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.targetId)) throw new HttpError(400, 'A valid target id is required.');
    if (typeof body.reasonCode !== 'string' || !reasonCodes.has(body.reasonCode)) throw new HttpError(400, 'Choose a report reason.');
    if (body.details !== undefined && body.details !== null && typeof body.details !== 'string') throw new HttpError(400, 'Report details must be text.');
    const details = typeof body.details === 'string' ? body.details.trim() : '';
    if (details.length > 2000) throw new HttpError(400, 'Report details must be 2000 characters or fewer.');
    const idempotencyKey = req.headers.get('x-idempotency-key')?.trim() ?? '';
    if (idempotencyKey.length < 8 || idempotencyKey.length > 200) throw new HttpError(400, 'A valid request id is required. Please retry.');
    const canonical = JSON.stringify({ targetType: body.targetType, targetId: body.targetId, reasonCode: body.reasonCode, details });
    const payloadHash = await sha256(canonical);
    const { data, error } = await admin.rpc('submit_report', {
      p_user_id: user.id, p_idempotency_key: idempotencyKey, p_payload_hash: payloadHash,
      p_target_type: body.targetType, p_target_id: body.targetId, p_reason_code: body.reasonCode,
      p_details: details || null,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data, persisted: true }, 200, req);
  } catch (error) { return handleError(error, req); }
});
