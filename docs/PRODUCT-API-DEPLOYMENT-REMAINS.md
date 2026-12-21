# Project Signal `product-api`: deployment package and remaining steps

## Complete source files

The updated function entrypoint is `supabase/functions/product-api/index.ts`. It supports the owner listing actions `manage_owned_service_listing` and news action `resubmit_news_submission`. It imports `../_shared/http.ts`, so deploy it together with `supabase/functions/_shared/http.ts` from the same project tree.

## Deployment status

- The owner-workflow database migration has already been applied to the configured Supabase project `gnzjjlwkzouppyrmxtoq` and its service-role-only grants were verified.
- The updated `product-api` Edge Function has **not** been deployed. Hosted version 5 remained active at the last check.
- The function is configured to require JWT verification. Keep `verify_jwt = true`; do not expose the function without authentication.
- No APK build, signing, app-store release, or physical-device end-to-end check has been performed.

## Deploy using Supabase CLI

From the full Project Signal repository root (the directory containing `supabase/config.toml`), authenticate with a Supabase access token supplied securely in your shell/CI environment, then run:

```bash
supabase functions deploy product-api --project-ref gnzjjlwkzouppyrmxtoq --use-api
```

Do not paste access tokens, service-role keys, or other secrets into chat, source files, or the APK. The CLI deploys the function directory and its relative shared import. Confirm that `supabase/config.toml` keeps `functions.product-api.verify_jwt = true` before deployment.

If using the Supabase Dashboard or another upload interface, upload **both** files with their correct relative paths:

```text
functions/product-api/index.ts
functions/_shared/http.ts
```

Use `index.ts` as the entrypoint and retain JWT verification. Do not replace `product-api` with the entrypoint alone: its shared import is required.

## After deployment

1. Confirm `product-api` is `ACTIVE`, its version increased above 5, and `verify_jwt` remains `true`.
2. Inspect the deployed source for `manage_owned_service_listing` and `resubmit_news_submission`.
3. Test using a regular verified provider account: read its own history, edit its own eligible listing (which must return to pending review), withdraw its own eligible listing, and resubmit its own `needs_changes` news submission.
4. Test that one account cannot edit/withdraw another user's listing and cannot resubmit another author's submission. Confirm non-eligible statuses are rejected.
5. Verify the database audit events and that the app receives expected success/error responses. Avoid testing destructive actions against real user content; use staging/test records.
6. Only after backend checks, run the app's browser and Android release tests, build/sign the APK, and perform physical-device verification before distribution.

The frontend controls and backend source are present, and the database migration is installed, but the features are not end-to-end until the updated Edge Function is deployed and verified.