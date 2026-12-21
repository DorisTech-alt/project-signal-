# Public Website Publishing Checklist

1. Choose a domain and a monitored contact mailbox; confirm ownership and renewal.
2. Publish the whole `website/` directory to HTTPS static hosting.
3. Verify small mobile layout, navigation, download-button disabled state, privacy page, release notes and browser console.
4. Replace development-stage privacy copy with the operator's complete approved privacy notice before collecting public data.
5. Do not set the release status to `released` until a signed APK exists and the checksum was verified after upload/download.
6. Enable the Google Play button only after the listing is publicly available.
7. Test official APK download on a mobile network and an alternate browser; ensure the served file hash equals the published SHA-256.
8. Keep deployment rollback available and update release notes for every shipped version.
