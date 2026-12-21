# Project Signal v0.6.19 — consolidated browser route fix

This update fixes the shared cause behind the account/auth browser-test failures.

## What changed

- The app restores only safe, top-level screens from a URL hash after refresh. The ordinary `/` route still opens Home.
- Transient screens (`create`, `review`, `submitted`, `proposal`, `contact`) are deliberately not restored because their draft/consent state is not persisted.
- Successful sign-in no longer redirects away from Account before account content renders.
- Tests for account/auth, settings, KYC, messaging, session lock, screen guides, authenticated product actions, reliability and submissions now explicitly start at `/#account`.
- Static verification guards these route conventions and rejects superseded migration filenames.

## Apply from Termux

1. Extract this ZIP into a temporary folder.
2. In the existing Git clone, remove superseded migration files if they remain. The four filenames are listed in the cleanup loop below.
3. Copy the package into the existing clone, excluding `.git`, local secrets, build outputs and installed dependencies.
4. Run checks, then commit and push once.

Example commands (adjust only the ZIP filename if the download name differs):

```bash
cd ~/project-signal-v0619/project-signal-app/project-signal-app

for file in \
  20261024100000_professional_communities.sql \
  20261104000000_community_category_revoke.sql \
  20261104020000_admin_only_audit_log.sql \
  20261105000000_owner_workflows.sql
do
  path="supabase/migrations/$file"
  if [ -f "$path" ]; then git rm -f "$path"; fi
done

rsync -av \
  --exclude='.git/' \
  --exclude='node_modules/' \
  --exclude='.env' \
  --exclude='.env.local' \
  --exclude='.env.production' \
  --exclude='android/.gradle/' \
  --exclude='android/app/build/' \
  ~/project-signal-update/project-signal-app/ \
  ~/project-signal-v0619/project-signal-app/project-signal-app/

# From the repository root:
deno task check
deno task build
deno task test:static
deno task test
```

Run the browser suite in GitHub Actions (or a workstation with the Playwright browser installed):

```bash
deno task test:browser
```

Do not run `supabase db reset --linked`. The remote migrations are already recorded; this update is for app route behavior, browser test setup and migration-file hygiene.
