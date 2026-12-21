# Project Signal public website scaffold

Static public landing/download portal. This is separate from the Android app and contains no backend or secrets.

## Preview

Open `index.html` in a browser or host the entire `website/` folder on a static HTTPS host. The page currently loads fonts from Google Fonts; the layout has local system fallbacks. For fully offline hosting, remove the Google Fonts `@import` from `assets/site.css`.

## Activating official downloads

Edit `release.json` only after there is an actual signed release:

- Set `status` to `released`.
- Set `version` and `releaseDate`.
- Set `apkUrl` to the official HTTPS APK file and `apkBytes` to its actual file size.
- Set `sha256` to the calculated APK checksum.
- Set `playStoreUrl` only after the Google Play listing is published.
- Set `supportEmail` to a monitored real mailbox.

The page intentionally keeps links disabled unless `status` is `released` and the URLs are HTTPS. Do not activate either link using a placeholder URL.

Before public launch, finalize the privacy notice and legal operator information. `privacy.html` currently communicates intended safeguards but explicitly states it is not final legal advice/policy.
