# Project Signal pre-release checks — 2026-10-17

## Completed in this workspace

- Installed dependencies and created `package-lock.json`; `npm ci --no-audit --no-fund` completed successfully.
- Fixed TypeScript errors in idempotency-key parameter inference and a proposal-button callback.
- `npm run typecheck` — passed.
- `npm test` — passed (static security/source checks and website release tests).
- `npm run build` — passed. Vite reports a non-fatal warning that the main minified JS chunk exceeds 500 kB.
- `npm audit --omit=dev --audit-level=high` — zero production dependency vulnerabilities reported.
- Replaced wildcard CORS in the shared legacy Edge Function HTTP helper with request-origin matching against comma-separated `APP_ALLOWED_ORIGINS`. Every legacy response and error path now passes the request to the shared response builder. Missing allowlist configuration fails closed for browser CORS (`Access-Control-Allow-Origin: null`). The product API already has its own allowlist. Configure the exact production origins for **both** deployment paths before release.
- Added same-transaction audit triggers for inserts into service listings, communities, community posts, news submissions, earning campaigns, and crypto campaigns. Removed the corresponding second network write to `audit_events` from `product-api`; an audit insert failure now rolls back the originating row insert.

## Not run / not certified

- The sandbox has no Docker, PostgreSQL client/server, or Supabase CLI. Consequently the migrations were **not** applied to a disposable Supabase instance, and the pgTAP/RLS suites were **not** executed. SQL syntax, grants, triggers, RLS behavior, and database transaction semantics remain unverified by execution.
- No live Supabase project, Supabase Security Advisor, deployed Edge Function integration, real anon/authenticated role matrix, concurrency test, Android package build, or device QA was run. Do not treat this report as launch certification.
- Several product API update-and-audit pairs (for example review/status changes and block/unblock actions) remain separate service-role calls and should be moved into database RPC transactions. This change only makes the six insert operations listed above atomic.
- Database-backed rate limiting and replay/duplicate testing across all routes remain necessary; the current checks are source/build level only.
- Legacy shared CORS should be tested using allowed and disallowed origins against a local or staging Supabase deployment before launch.

## Release gate

Do not use real-user data until migrations and all database security tests pass against a disposable local/staging Supabase stack, and the remaining transaction pairs and role/rate-limit/replay tests are resolved. Set `APP_ALLOWED_ORIGINS` to the exact HTTPS website origins and required Capacitor origins in Supabase Edge Function secrets; never use `*`.
