import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';

const allowedRequestTypes = new Set(['access', 'correction', 'deletion']);

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.requestType !== 'string' || !allowedRequestTypes.has(body.requestType)) {
      throw new HttpError(400, 'Choose access, correction or deletion as the request type.');
    }
    if (body.details !== undefined && body.details !== null && typeof body.details !== 'string') {
      throw new HttpError(400, 'Request details must be text.');
    }
    const details = typeof body.details === 'string' ? body.details.trim() : '';
    if (details.length > 2000) throw new HttpError(400, 'Request details must be 2000 characters or fewer.');
    if (body.requestType === 'correction' && details.length < 5) {
      throw new HttpError(400, 'Briefly explain what information needs correction.');
    }
    const idempotencyKey = req.headers.get('x-idempotency-key')?.trim() ?? '';
    if (idempotencyKey.length < 8 || idempotencyKey.length > 200) throw new HttpError(400, 'A valid request id is required. Please retry.');
    const canonical = JSON.stringify({ requestType: body.requestType, details });
    const payloadHash = await sha256(canonical);
    const { data, error } = await admin.rpc('submit_privacy_request', {
      p_user_id: user.id,
      p_idempotency_key: idempotencyKey,
      p_payload_hash: payloadHash,
      p_request_type: body.requestType,
      p_details: details || null,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data, persisted: true }, 200, req);
  } catch (error) {
    return handleError(error, req);
  }
});
