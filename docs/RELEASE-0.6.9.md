# Private verification — 0.6.9

Added account-level private KYC intake for portraits, NIN evidence and state-of-origin/residence evidence. Artisans and traders additionally provide trade/business evidence and a work/shop image. Separate origin and residence wording avoids treating residency documents as proof of origin. Informal workers can use training, association or permit evidence; CAC registration is not mandatory for every applicant.

Added independent admin/support review with authenticator MFA, self-review denial, audited short-lived document previews, external case references, changes/rejection and approval. Uploads do not automatically authenticate NIN, establish liveness or validate a business. Approved KYC now gates service publication and payout request/approval/payment transitions. Consent withdrawal or approval revocation removes adult eligibility and suspends listings.

Private Storage, server-only tables, ownership checks, raster-header/size validation and scheduled evidence cleanup are deployed. Draft evidence expires after seven days, submitted evidence after thirty days. Deletion waits out outstanding upload tokens and is processed in bounded batches. Minimal application and audit records remain; see KYC-OPERATIONS.md for monitoring, operating requirements and provider limitations.

## Verified

- Deno production build, Edge type checks and Capacitor Android sync pass.
- Static and website checks pass; 25 HTTP, 85 embedded PostgreSQL and seven image-header assertions pass. The database Auth contract is stubbed.
- Four browser suites pass with synthetic backend fixtures: Auth, staff MFA, settings and KYC. KYC covers five uploads, unsupported MIME rejection, incomplete submission denial, submission locking, independent preview, required approval references, consent withdrawal and 320/390/1440 layouts.
- Connected project: eight applied migrations, 21 deployed functions. KYC anonymous access returns 401, unapproved Origin returns 403 and invalid maintenance token returns 401.
- Private bucket has the configured MIME/size limits; no browser Storage policies or KYC table SELECT/RPC execution grants exist. Security advisor reported no warnings/errors at review; server-only tables intentionally have RLS with no browser policies.
- Scheduled maintenance is active. An empty-queue Vault-authenticated call returned HTTP 200, zero removals and zero failures. No secret was exported and no real applicant documents were used.

## Remaining checks

Gmail SMTP configuration and actual delivery; real-account authentication/password recovery; authorised independent NIN/state/business checks; deletion under backlog/failure conditions; final operator privacy notice; bank-account ownership and transfer/reconciliation integration; GitHub native APK compilation and signing; Android launch/accessibility/haptics on a physical device. No compiled APK is included in this source package.

The previously configured splash, contact editing without phone OTP, email password recovery, manual payout ledger and native haptic bridge remain in place. START-HERE.md explains how to build the debug or signed release from GitHub.
