# Android Build, Signing and Distribution Runbook

For current GitHub automation and signing variables, use [START-HERE.md](../START-HERE.md). The workflow targets JDK 21 and Android SDK 36.

## Status at handoff

The Capacitor 8 Android platform project is included and synchronised with the app. Native compilation, signing and physical-device testing have not been completed. Use the existing `android/` project; do not regenerate it.

## Toolchain

- Deno 2.9 or newer. The build uses Deno compatibility for its package dependencies and does not require the Node.js executable.
- Android Studio compatible with Capacitor 8 (the official Capacitor setup guide currently lists Android Studio 2025.2.1 minimum), plus an Android SDK installation.
- A physical Android test phone and USB debugging for device QA; emulator is optional and may be heavy on low-RAM machines.
- A private release signing keystore, kept out of source control and backed up securely.

Official setup: https://capacitorjs.com/docs/getting-started/environment-setup  
Official installation flow: https://capacitorjs.com/docs/getting-started

## First Android project generation

From `project-signal-app/` on a machine with internet and prerequisites:

```bash
deno install --node-modules-dir=auto --allow-scripts=npm:esbuild
deno task android:sync
deno task android:open
```

If `android/` already exists, do not run `cap add android` again; use:

```bash
deno task android:sync
deno task android:open
```

The `android/` directory is the native Android project. It should be kept under source control after it has been generated and reviewed.

## Test build

Use Android Studio's Run action on a connected test device. Confirm: launch; navigation; back button; keyboard forms; screen rotation behavior; poor/absent network; auth expiry; upload permissions only if later added; deep links; crash-free navigation; app upgrade over prior version; smaller screens and accessibility text scaling.

A debug APK can be built from Android Studio's Build menu or, from a shell where the Android toolchain is correctly installed:

```bash
cd android
./gradlew assembleDebug
```

On Windows use `gradlew.bat assembleDebug`. Output is typically under `android/app/build/outputs/apk/debug/`.

## Signed release APK and AAB

1. Generate a release signing key locally and record its alias. Store keystore and passwords in a secure password manager/offline backup; never commit them or send them in chat.
2. Configure signing through a local, ignored Gradle properties file or the secret-management option approved for the build environment. Do not hardcode secrets in repository files.
3. Build the release APK for direct distribution and AAB for Google Play. Typical Gradle tasks are `assembleRelease` and `bundleRelease`; confirm the project's generated Gradle configuration first.
4. Test the signed APK from a clean install and as an upgrade. Keep the signing key stable for future upgrades.
5. Calculate a SHA-256 checksum of the final APK; compare after upload/download. Publish version, size, checksum, release notes and minimum supported Android version.
6. Upload the AAB to Play Console, complete policy/data-safety/store-listing tasks and wait for publication before enabling the Google Play website button.

## Direct APK website publishing

Edit `website/release.json` only after a signed build exists. Set status to `released` and supply official HTTPS `apkUrl`, exact version, byte size, SHA-256, release date and changelog URL. Set `playStoreUrl` only after the live Google Play listing exists. Test both links in a mobile browser, verify checksum, check HTTP content type, and download the APK from an unrelated network before announcement.

Android may ask users to allow installation from their browser/file manager. Explain this clearly and advise users to install only from the official Project Signal website. Do not instruct users to disable Play Protect or bypass security warnings.

## Rollback and incident response

If a release is compromised or faulty: disable the direct download link; preserve artifact/hash/logs; notify users through the official support channel; investigate; publish a fixed higher version signed with the same key; request store review/update as needed; do not silently swap the APK at an unchanged URL without updating version and checksum metadata.

## Release checklist

- [ ] Final requirements and UI approved
- [ ] Staging backend migration and tests passed
- [ ] Edge Functions deployed and integration-tested
- [ ] No secret key in source, web bundle or APK
- [ ] Permission and data collection review completed
- [ ] Low-end Android, network and accessibility tests passed
- [ ] Privacy notice, support contact and operator details published
- [ ] Signed APK/AAB produced and repeatably installable
- [ ] SHA-256 verified after upload/download
- [ ] Website metadata/links checked
- [ ] Google Play listing actually live before store link activated
- [ ] Backup/restore, incident, moderation and finance runbooks staffed


## Testing readiness

Before describing any preview as test-ready, follow `TEST-READINESS.md`. Static checks and website release-gate tests do not replace dependency-backed build, backend integration or physical Android device testing.
