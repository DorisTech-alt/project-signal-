# Project Signal sponsor portal

Standalone Vite sponsor workspace for benefactor profiles, contribution submissions, status tracking, and the verified impact showcase.

## Vercel

Set **Root Directory** to `web/sponsor`, framework preset to **Vite**, and output directory to `dist`.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the project environment.

Use `npm install`, `npm run typecheck` and `npm run build` from this directory. Add the deployed HTTPS origin to `APP_ALLOWED_ORIGINS` for the Supabase functions and to Auth redirect settings. Only use the public key.
