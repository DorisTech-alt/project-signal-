# Project Signal admin workspace

Standalone Vite workspace for waitlist operations, verification review, sponsor decisions, editorial review, moderation, and finance review. Access is checked by the product API and requires the appropriate role and two-step verification.

## Vercel

Set **Root Directory** to `web/admin`, framework preset to **Vite**, and output directory to `dist`.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the project environment.

Use `npm install`, `npm run typecheck` and `npm run build` from this directory. Add the deployed HTTPS origin to `APP_ALLOWED_ORIGINS` for the Supabase functions and to Auth redirect settings. Only use the public key.
