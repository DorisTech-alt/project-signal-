import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.proposalId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.proposalId)) throw new HttpError(400, 'A valid proposal id is required.');
    if (typeof body.grant !== 'boolean') throw new HttpError(400, 'Choose whether to grant or revoke contact access.');
    const scope = body.grant ? String(body.scope ?? '') : String(body.scope ?? 'email');
    if (body.grant && !['email', 'email_and_phone'].includes(scope)) throw new HttpError(400, 'Choose a valid contact scope.');
    const expiryHours = body.expiryHours === undefined ? 168 : Number(body.expiryHours);
    if (body.grant && (!Number.isInteger(expiryHours) || expiryHours < 1 || expiryHours > 720)) throw new HttpError(400, 'Consent expiry must be between 1 and 720 hours.');
    const { data, error } = await admin.rpc('apply_contact_consent', {
      p_requester_id: user.id, p_proposal_id: body.proposalId, p_grant: body.grant,
      p_scope: scope, p_purpose: 'discuss_proposal', p_expiry_hours: body.grant ? expiryHours : 0,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
