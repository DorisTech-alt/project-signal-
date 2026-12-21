import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (typeof body.proposalId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.proposalId)) {
      throw new HttpError(400, 'A valid proposal id is required.');
    }
    const { data, error } = await admin.rpc('get_contact_consent_status', {
      p_requester_id: user.id,
      p_proposal_id: body.proposalId,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) {
    return handleError(error, req);
  }
});
