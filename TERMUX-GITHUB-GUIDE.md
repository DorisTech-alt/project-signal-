# Project Signal 0.6.19 — Termux to GitHub and Android APK

This guide is for the ZIP named `Project-Signal-v0.6.19-REVIEWED-SOURCE.zip`. The ZIP contains source and Android project files, not a compiled APK. GitHub Actions builds the APK on its hosted Linux runner; you do not need Android Studio or the Android SDK in Termux.

## 1. Prepare Termux and extract the project

Install/update Termux from the same trusted source, then run:

```bash
pkg update && pkg upgrade -y
pkg install git gh unzip -y
termux-setup-storage
```

Allow storage access. Confirm the downloaded ZIP name:

```bash
ls -lh "$HOME/storage/downloads/Project-Signal-v0.6.19-REVIEWED-SOURCE.zip"
mkdir -p "$HOME/project-signal-v0.6.19"
unzip "$HOME/storage/downloads/Project-Signal-v0.6.19-REVIEWED-SOURCE.zip" -d "$HOME/project-signal-v0.6.19"
cd "$HOME/project-signal-v0.6.19/project-signal-app"
ls -la
grep '"version"' package.json
```

If your downloaded filename has `(1)` or another suffix, use the exact name printed by `ls`. The project root must contain `deno.json`, `android/`, `supabase/`, `src/` and `.github/`.

## 2. Sign in to GitHub

```bash
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
gh auth status
```

Complete the browser/device-code flow. Never paste your GitHub token into chat or commit it.

## 3A. Create a new GitHub repository

Use this only if you do not already have a Project Signal repository:

```bash
cd "$HOME/project-signal-v0.6.19/project-signal-app"
git init -b main
read -r -p "Git commit name: " signal_git_name
read -r -p "Git commit email (or GitHub noreply email): " signal_git_email
git config user.name "$signal_git_name"
git config user.email "$signal_git_email"
git add .
git status
git commit -m "Project Signal 0.6.19 reviewed update"
gh repo create project-signal-app --private --source=. --remote=origin --push
```

If `project-signal-app` already exists, choose a different repository name or use section 3B.

## 3B. Update an existing GitHub repository

Do not overwrite another app or discard uncommitted changes. Clone your existing Project Signal repository into a separate folder (replace the owner/repository if yours differs):

```bash
cd "$HOME"
gh repo clone YOUR_GITHUB_USERNAME/project-signal-app signal-github-v0619
cd "$HOME/signal-github-v0619"
git status --short
```

If `git status --short` shows existing changes, stop and inspect them first. Then copy the reviewed project files into the clone while preserving its `.git` directory:

```bash
cp -a "$HOME/project-signal-v0.6.19/project-signal-app/." "$HOME/signal-github-v0619/"
cd "$HOME/signal-github-v0619"
git status --short
```

Review the list. Make sure it is the Project Signal project and that `.env`, keys, keystores, `node_modules/` and build outputs are not being committed. Then:

```bash
git add .
git status
git commit -m "Update Project Signal to 0.6.19"
git push
```

Do not use `git push --force`. If Git reports a rejected push, stop and inspect `git status` and `git pull --rebase` output before proceeding.

## 4. Configure GitHub Actions variables and secrets

In GitHub **Settings → Secrets and variables → Actions**, set:

| Type | Name | Value |
|---|---|---|
| Variable | `SUPABASE_PROJECT_REF` | `gnzjjlwkzouppyrmxtoq` |
| Variable | `VITE_SUPABASE_URL` | `https://gnzjjlwkzouppyrmxtoq.supabase.co` |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key from that same Supabase project |
| Secret | `SUPABASE_ACCESS_TOKEN` | Owner-generated Supabase Management API token |

You can set them using `gh` after authenticating:

```bash
gh variable set SUPABASE_PROJECT_REF --body "gnzjjlwkzouppyrmxtoq"
gh variable set VITE_SUPABASE_URL --body "https://gnzjjlwkzouppyrmxtoq.supabase.co"
read -r -p "Paste the matching Supabase publishable key: " signal_publishable_key
printf '%s' "$signal_publishable_key" | gh variable set VITE_SUPABASE_PUBLISHABLE_KEY
unset signal_publishable_key
gh secret set SUPABASE_ACCESS_TOKEN
```

For the secret command, paste your Supabase access token when prompted. Create it from https://supabase.com/dashboard/account/tokens. This is not the publishable key. Never put the management token, database password, service-role key or secret key in a `VITE_` variable.

## 5. Deploy the reviewed backend

The connected backend was inspected on 4 November 2026. Its fourteen recorded migrations include the community, owner-workflow and administrator-only audit corrections. The social-experience migration is pending and must be applied only through the guarded workflow. The packaged migration filenames now match the actual remote migration versions, so the CLI will not try to replay them under old timestamps. The audit-log fix has already been applied and verified.

Review the social migration, then start the workflow with migration application enabled only when ready:

```bash
gh workflow run backend.yml -f apply_migration=false
gh run list --workflow backend.yml --limit 5
```

Copy the numeric ID of the newest Backend update run, then:

```bash
read -r -p "Backend workflow run ID: " signal_backend_run
gh run watch "$signal_backend_run" --exit-status
```

This workflow runs the backend checks and deploys the checked-in Edge Functions, including the updated `product-api` required for owner listing edits/withdrawals and news resubmission. Do not build/release the APK until this workflow succeeds. If it fails, inspect:

```bash
gh run view "$signal_backend_run" --log-failed
```

Share only the failing step and error text, with tokens and private values removed.

## 6. Build the Android test APK

```bash
gh workflow run android.yml -f release=false -f live_login=false
gh run list --workflow android.yml --limit 5
read -r -p "Android workflow run ID: " signal_android_run
gh run watch "$signal_android_run" --exit-status
```

Only after the run succeeds, download the artifact:

```bash
mkdir -p "$HOME/storage/downloads/Project-Signal-APK"
gh run download "$signal_android_run" --dir "$HOME/storage/downloads/Project-Signal-APK"
find "$HOME/storage/downloads/Project-Signal-APK" -type f -name 'app-debug.apk'
signal_apk_path="$(find "$HOME/storage/downloads/Project-Signal-APK" -type f -name 'app-debug.apk' -print -quit)"
test -n "$signal_apk_path" && termux-open --view "$signal_apk_path"
```

Follow Android's install prompt. This is a debug-signed test build. For a signed release APK/AAB, create and back up your own keystore, add the four signing secrets listed in `START-HERE.md`, and run the Android workflow with `release=true`. Never commit the keystore.

## 7. Important owner and device checks

- Admin account: confirm the intended account first, then have the project owner run `supabase/bootstrap-admin.sql` in the correct Supabase SQL editor. Enrol and verify MFA before staff actions.
- Email OTP: configure SMTP and the four matching HTML templates in Supabase Auth; real mailbox delivery is not proven by a build.
- Android: test install, upgrade, login, email proof, MFA, inactivity lock, keyboard, rotation, back navigation, reduced motion, offline handling and notifications on a physical phone.
- Backend: test owner listing edits/withdrawals and news resubmission, community access, moderation and admin-only audit-log access.

Do not run `supabase db reset --linked` against the production project. Payouts, independent identity checks, privacy fulfilment, backup restoration and real push delivery remain operational checks.
