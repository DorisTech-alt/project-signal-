# Project Signal 0.6.19

Project Signal is a React + TypeScript application packaged for Android with Capacitor, backed by Supabase Auth, PostgreSQL and Deno Edge Functions. Version 0.6.19 adds provider-owned service listing edits/withdrawals, editorial resubmission after requested changes, stable history pagination and security refinements. See [UPDATE-0.6.19.md](UPDATE-0.6.19.md).

Start with [START-HERE.md](START-HERE.md) for the current deployment and Android build process, or [TERMUX-GITHUB-GUIDE.md](TERMUX-GITHUB-GUIDE.md) for phone-only GitHub setup. Push the contents of this directory as the repository root, including `.github/`, `android/`, `supabase/` and `deno.json`.

## Stack and local development

The app and Edge Functions use Deno 2.9.6. Dependencies are pinned in `package.json` and `package-lock.json`; do not regenerate the lockfile casually.

```sh
deno install --node-modules-dir=auto --allow-scripts=npm:esbuild
deno task test
deno task build
deno task dev
```

## Supabase

The checked-in migration history is aligned with the connected project, including the remote migration timestamps. Do not manually replay SQL or run `supabase db reset --linked` against production. Use the guarded **Backend update** workflow after reviewing changes. It deploys the packaged Edge Functions, including the updated `product-api`. See [docs/BACKEND-DEPLOYMENT.md](docs/BACKEND-DEPLOYMENT.md).

The audit-log reader is restricted to the administrator role and its function execute grant is server-only. Never place a service-role/secret key or Supabase management token in frontend variables or source files.

Student registration phase 1 and institution catalog maintenance are described in [docs/STUDENT-REGISTRATION.md](docs/STUDENT-REGISTRATION.md).

## Android

GitHub Actions builds Android using JDK 21 and Android SDK 36. The ZIP contains Android source, not a compiled APK. Follow [START-HERE.md](START-HERE.md) to run checks and download the APK artifact. A signed release requires your own protected keystore and the four documented GitHub Actions secrets.

## Independent web deployments

Deploy [landing](web/landing/README.md), [sponsor](web/sponsor/README.md) and [admin](web/admin/README.md) as separate Vercel projects. Configure `VITE_SPONSOR_SITE_URL` with the sponsor deployment URL before building Android. Capacitor syncs only the root `dist/`. Sponsor accounts need identity verification in the app; staff use Security on the admin site for two-step verification before opening Staff tools.
