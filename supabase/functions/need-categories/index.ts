import { isOptions, jsonResponse } from '../_shared/http.ts';

const categories = [
  'Daily essentials',
  'Learning and skills',
  'Transport and access',
  'Food and convenience',
  'Repairs and services',
  'Other / not sure',
] as const;

Deno.serve(async (req: Request) => {
  if (isOptions(req)) return jsonResponse({ ok: true }, 200, req);
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405, req);
  return jsonResponse({ categories }, 200, req);
});
