# Project Signal — staging and release status (2026-10-17)

## Branding and copy updates

The supplied SVG is still the source of truth for the app and website brand mark. It is now used in the app header and home illustration, and the public site uses it for visible marks and the browser favicon. The project now includes a 1024×1024 PNG app/store icon, 192px and 512px browser icons, a website PNG share image, and Capacitor-compatible icon-only, foreground and background source assets. The site’s external share-card metadata points to the temporary preview PNG.

The app’s internal-codename label has been removed. Copy was revised to remove the repeated “NEWS / News” label, overlapping section headings, repeated release-status text, and slogan-like or overly technical wording. The related static assertion now checks for the revised plain-language privacy explanation.

## Verification and temporary previews

The app and website previews were checked in the browser. The app, public site, SVGs and PNG icon routes returned HTTP 200. TypeScript checking, the static verification suite, website release tests and the production build pass. Vite retains its existing advisory that the JavaScript bundle exceeds 500 kB.

- Public website: https://4174-idmz6plspgrrdrzawhdrz-4485f83f.us5.manus.computer/
- Interactive prototype: https://4173-idmz6plspgrrdrzawhdrz-4485f83f.us5.manus.computer/
- External/share icon PNG: https://4174-idmz6plspgrrdrzawhdrz-4485f83f.us5.manus.computer/assets/signal.png

The preview URLs are temporary and must not be retained as production canonical or CORS origins. The app prototype has no backend configured and warns against entering real data.

## Native Android and backend status

The repository does not contain a generated `android/` platform project. The PNG and adaptive foreground/background sources are ready for Capacitor asset generation, but launcher mipmaps and adaptive-icon XML are not yet installed under `android/app/src/main/res`.

No database migrations or Edge Functions were applied or deployed. The approved staging project `gnzjjlwkzouppyrmxtoq` still reports an empty migration ledger and function inventory. The workspace has no authenticated Supabase CLI profile or CLI/database credentials; the available management API requires full SQL and function source in the request rather than accepting repository file paths. No partial backend changes were made.
