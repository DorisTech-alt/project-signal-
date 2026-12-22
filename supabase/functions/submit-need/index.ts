import { authenticateRequest, handleError, HttpError, isOptions, jsonResponse, parseJsonObject, requirePost, sha256 } from '../_shared/http.ts';

const allowedCategories = new Set(['Daily essentials', 'Learning and skills', 'Transport and access', 'Food and convenience', 'Repairs and services', 'Other / not sure']);
const allowedTiming = new Set(['No preference', 'As soon as practical', 'Within a week', 'Within a month', 'Longer term']);

function textField(value: unknown, min: number, max: number, label: string): string {
  if (typeof value !== 'string') throw new HttpError(400, `${label} is required.`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw new HttpError(400, `${label} must be between ${min} and ${max} characters.`);
  return trimmed;
}

function optionalText(value: unknown, max: number, label: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, `${label} is invalid.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return trimmed || null;
}

function budgetToKobo(value: unknown, label: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000_000 || !Number.isSafeInteger(Math.round(amount * 100))) {
    throw new HttpError(400, `${label} is invalid.`);
  }
  return Math.round(amount * 100);
}

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  try {
    requirePost(req);
    const { user, admin } = await authenticateRequest(req);
    const body = await parseJsonObject(req);
    if (body.over18 !== true) throw new HttpError(400, 'Confirm that you are aged 18 or older before submitting.');
    const title = textField(body.title, 1, 80, 'Title');
    const description = textField(body.description, 1, 240, 'Description');
    const broadAreaLabel = optionalText(body.area, 80, 'Location');
    const categoryKey = textField(body.category, 1, 80, 'Category');
    const timing = body.timing === undefined || body.timing === '' ? 'No preference' : textField(body.timing, 1, 80, 'Timeline');
    if (!allowedCategories.has(categoryKey)) throw new HttpError(400, 'Choose one of the available categories.');
    if (!allowedTiming.has(timing)) throw new HttpError(400, 'Choose a valid timeline.');
    const budgetMinKobo = budgetToKobo(body.budgetMin, 'Minimum budget');
    const budgetMaxKobo = budgetToKobo(body.budgetMax, 'Maximum budget');
    if (budgetMinKobo !== null && budgetMaxKobo !== null && budgetMinKobo > budgetMaxKobo) {
      throw new HttpError(400, 'Minimum budget cannot exceed maximum budget.');
    }
    const idempotencyKey = req.headers.get('x-idempotency-key')?.trim() ?? '';
    if (idempotencyKey.length < 8 || idempotencyKey.length > 200) throw new HttpError(400, 'A valid request id is required. Please try submitting again.');
    const canonicalPayload = JSON.stringify({ title, description, area: broadAreaLabel, category: categoryKey, budgetMinKobo, budgetMaxKobo, timing, over18: true });
    const payloadHash = await sha256(canonicalPayload);
    const { data, error } = await admin.rpc('submit_need', {
      p_user_id: user.id,
      p_idempotency_key: idempotencyKey,
      p_payload_hash: payloadHash,
      p_title: title,
      p_description: description,
      p_broad_area_label: broadAreaLabel,
      p_category_key: categoryKey,
      p_frequency: 'Sometimes',
      p_budget_min_kobo: budgetMinKobo,
      p_budget_max_kobo: budgetMaxKobo,
      p_timing: timing,
      p_over_18: true,
    });
    if (error) throw new Error(error.message);
    return jsonResponse({ data, persisted: true }, 200, req);
  } catch (error) {
    return handleError(error, req);
  }
});
