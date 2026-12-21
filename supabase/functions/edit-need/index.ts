import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost } from '../_shared/http.ts';
const categories = new Set(['Daily essentials', 'Learning and skills', 'Transport and access', 'Food and convenience', 'Repairs and services', 'Other / not sure']);
const frequencies = new Set(['Often', 'Sometimes', 'Rarely']);
const timings = new Set(['No preference', 'As soon as practical', 'Within a week', 'Within a month', 'Longer term']);
Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const b = await parseJsonObject(req);
    if (typeof b.needId !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.needId)) throw new HttpError(400, 'A valid need id is required.');
    if (typeof b.description !== 'string' || b.description.trim().length < 12 || b.description.trim().length > 800) throw new HttpError(400, 'Description must be 12–800 characters.');
    if (typeof b.area !== 'string' || b.area.trim().length < 1 || b.area.trim().length > 80) throw new HttpError(400, 'Broad area must be 1–80 characters.');
    if (typeof b.category !== 'string' || !categories.has(b.category)) throw new HttpError(400, 'Choose a valid category.');
    if (typeof b.frequency !== 'string' || !frequencies.has(b.frequency)) throw new HttpError(400, 'Choose a valid frequency.');
    if (typeof b.timing !== 'string' || !timings.has(b.timing)) throw new HttpError(400, 'Choose a valid timing option.');
    const min = b.budgetMin === '' || b.budgetMin == null ? null : Math.round(Number(b.budgetMin) * 100);
    const max = b.budgetMax === '' || b.budgetMax == null ? null : Math.round(Number(b.budgetMax) * 100);
    if ((min !== null && (!Number.isSafeInteger(min) || min < 0)) || (max !== null && (!Number.isSafeInteger(max) || max < 0))) throw new HttpError(400, 'Budget is invalid.');
    if (min !== null && max !== null && min > max) throw new HttpError(400, 'Minimum budget cannot exceed maximum budget.');
    const { data, error } = await admin.rpc('edit_need', {
      p_user_id: user.id, p_need_id: b.needId, p_description: b.description.trim(), p_broad_area_label: b.area.trim(),
      p_category_key: b.category, p_frequency: b.frequency, p_budget_min_kobo: min, p_budget_max_kobo: max, p_timing: b.timing,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data }, 200, req);
  } catch (error) { return handleError(error, req); }
});
