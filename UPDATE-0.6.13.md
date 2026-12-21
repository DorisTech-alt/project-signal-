# Project Signal 0.6.13

## Changes

- Services, Communities, News, Earn and campaign guides now open in Help instead of occupying the top of each section. Section Help opens the relevant topic. Help is also available from the navigation menu.
- Replaced visible “workspace” labels with Home, Menu and My services. Shortened provider and request language.
- Removed the persistent early-access explanation banner; release information remains in Help. A genuine missing-configuration notice still appears when needed.
- Replaced the hardcoded Home counts, “Not connected” and “Preview only” messages with recent services and news from the backend. Empty results and unavailable results are distinct.
- Public lists and secondary account data load independently. A failed reviews or inquiries request no longer hides a successful primary list. Failed primary lists do not display a false empty-state message. Retry is available on loading errors, and stale requests cannot overwrite a later screen or account.
- Feed errors distinguish expired sessions, access restrictions, unavailable services and connection failures. Feed limits remain bounded to 1–100.
- The Backend update workflow now deploys public-feed and checks the public feeds after deployment. It continues to verify database upgrades and access restrictions.
- Updated web assets are included in both dist and the Android project. Android version is 0.6.13, build 613.

## Backend verification on 19 October 2026

The connected project contains all ten packaged migrations and 23 active functions. All seven public feeds returned HTTP 200 and list-shaped responses from the Android origin. Signed-out community posts and funded campaigns returned HTTP 403. An unknown feed returned HTTP 400. Services currently has no approved public listings; an empty list does not indicate a failed backend.

This update does not add test listings to the live project or change live database data. Hosted function sources and migration inventory were inspected; the frontend and deployment workflow are the changes in this package.

## Validation

Deno production build, TypeScript frontend/Edge checks, Android asset sync and the packaged regression suite passed, including 140 embedded PostgreSQL assertions. Product browser checks cover live-response rendering with fixtures, contextual Help, partial loading failure, Retry, the failure/empty distinction and widths of 320, 390 and 1440 pixels. All six browser suites (auth, admin, settings, KYC, messaging and product screens) passed. Public HTTP checks were made against the hosted project; authenticated browser checks use fixtures.

A physical Android device, real-account email delivery, signed release APK, identity review and actual payout processing still require operational checks. No APK is included in this source archive.

## Install and update

1. Back up your current repository, then extract this archive over the project source. Keep your existing .git folder and private configuration.
2. Push the changed files to your existing repository. Run the Android verification and APK workflow and install its new debug APK for testing. Merely replacing source files does not update an installed APK.
3. Run Backend update when deploying packaged backend sources. Existing migrations are already installed in the connected project; leave apply_migration disabled unless its checks identify a missing reviewed migration.
4. To build locally with Deno: `deno install --node-modules-dir=auto --allow-scripts=npm:esbuild`, then `deno task test` and `deno task android:sync`. The project continues to use Deno; no Node.js runtime is required for these commands or the app/backend.

See docs/BACKEND-DEPLOYMENT.md and TERMUX-GITHUB-GUIDE.md for the existing setup and GitHub workflow instructions.
