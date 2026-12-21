import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.proposalId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.proposalId)) throw new HttpError(400, 'A valid proposal id is required.');
    // DB checks ownership, proposal status, expiry and current consent and logs access in one transaction.
    const { data, error } = await admin.rpc('authorize_contact_access', { p_provider_user_id: user.id, p_proposal_id: body.proposalId });
    if (error) throw new Error(error.message);
    return jsonResponse({ data, auditRecorded: true, warning: 'Use contact data only for the disclosed proposal discussion purpose.' }, 200, req);
  } catch (error) { return handleError(error, req); }
});
