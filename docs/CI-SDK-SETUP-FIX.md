# Android setup fix — 0.6.10

The first hosted run failed before app tests or native compilation. `android-actions/setup-android@v3` invoked `sdkmanager tools`, which Google no longer serves. The action exited with `Failed to find package 'tools'`.

The Android workflow now uses `android-actions/setup-android@v4`. Its default additional package is `platform-tools`, and it handles the retired tools package without this failure. The existing following step still installs Android platform 36 and build-tools 36.0.0.

For a repository already pushed from Termux, update its workflow in place:

```bash
cd ~/signal-v0.6.10/project-signal-app
sed -i 's|android-actions/setup-android@v3|android-actions/setup-android@v4|' .github/workflows/android.yml
git diff -- .github/workflows/android.yml
git add .github/workflows/android.yml
git commit -m "Fix Android SDK setup action"
git push
```

The push starts a new run on main/master. Re-running the old failed run alone uses its old workflow revision, so push the fix first. Watch the new run with `gh run list --workflow android.yml --limit 5`. For another failure, fetch its log with the actual numeric run ID.

Workflow YAML and its shell steps pass local syntax checks. Native GitHub execution is not verified by those checks. No app code, version code, backend schema, credential or phone installation changes are required for this workflow-only fix.

Source: https://github.com/android-actions/setup-android#the-deprecated-tools-package
