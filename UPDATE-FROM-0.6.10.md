# Update your existing Project Signal repository

Download `Project-Signal-v0.6.12-complete.zip` into Downloads. Keep using your existing GitHub repository and its secrets. This update includes a device verification migration and Edge Function. Deploy the backend after pushing, before testing login.

Run in Termux:

```bash
pkg install rsync unzip -y
mkdir -p "$HOME/signal-update-v0.6.12"
unzip "$HOME/storage/downloads/Project-Signal-v0.6.12-complete.zip" -d "$HOME/signal-update-v0.6.12"
cd "$HOME/signal-v0.6.10/project-signal-app"
git status --short
```

Review any local edits first. The following command copies the updated source and backs up files it replaces. It preserves `.git`, local environment files, installed dependencies, signing keys and native Firebase configuration:

```bash
rsync -a --backup --backup-dir="$HOME/signal-backup-v0.6.12" \
  --exclude='.git/' --exclude='node_modules/' \
  --exclude='.env' --exclude='.env.*' \
  --exclude='*.jks' --exclude='*.keystore' \
  --exclude='android/local.properties' \
  --exclude='android/app/google-services.json' \
  "$HOME/signal-update-v0.6.12/project-signal-app/" ./
```

Remove the retired duplicate login component (the new flow replaces it):

```bash
rm -f src/components/EmailAccess.tsx
git diff --stat
git add .
git commit -m "Add password signup and verified-device email login"
git push
```

Deploy the backend using your existing Actions variable and secret:

```bash
gh workflow run backend.yml -f apply_migration=true
gh run list --workflow backend.yml --limit 5
```

Open the newest run and require it to pass. Use its actual numeric run ID with `gh run watch` and `gh run view --log-failed`; never type a literal placeholder such as RUN_ID. This workflow checks prior state and applies only missing reviewed migrations. Do not manually replay existing SQL.

The push also starts an Android build. Check the run:

```bash
gh run list --workflow android.yml --limit 5
```

Select the new run, then use its numeric ID with `gh run watch ID --exit-status` and `gh run download ID --dir "$HOME/storage/downloads/Project-Signal-APK-v0.6.12"`. Replace ID with the actual number shown. The APK is available only after a successful run.

The updated workflow retains `android-actions/setup-android@v4`. Your GitHub variables, access token and SMTP settings remain in their respective services. Keep using the existing repository. Do not replay existing migrations.

For login emails, both Confirm signup and Magic Link must contain `{{ .Token }}`. Keep Reset password and Reauthentication code templates too. Existing email-only members can set their first password with Forgot password. Signup now uses name/email/password followed by confirmation; login uses email/password and asks for a code on an unrecognised installation. Staff MFA and all feature verification gates remain required.
