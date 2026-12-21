# Private verification operations — 0.6.9

## Evidence and decisions

| Applicant | Required private evidence |
| --- | --- |
| Individual | Clear portrait, NIN evidence, state evidence |
| Artisan, barber or other trade | The above, trade evidence, work/workplace photo |
| Market trader or business owner | The above, business evidence, shop/stall/work photo |

The form records full name, declared date of birth (18+), occupation, state/FCT, LGA and whether the claim concerns origin or residence. It does not request a typed full NIN. The NIN evidence image can still contain that sensitive identifier and must be handled accordingly.

For state origin, request an appropriate state/LGA certificate and confirm with its issuer. For residence, use appropriate residency evidence; it does not prove origin or nationality. For artisans, examples include an apprenticeship/training certificate or trade-association confirmation. Traders may provide a market-association letter, stall permit or shop registration. CAC registration is an option, not a requirement for every informal worker. Examples are review inputs, not automatic proof of authenticity or universal government requirements.

An admin or support reviewer must authenticate with MFA (aal2). The server prevents self-review. Approval requires independent checks and external case references for identity and state, plus business/trade checks for artisans/traders. Use an authorised identity verification process/provider; this release does not call NIMC or a liveness service. Do not treat matching names, a portrait or an uploaded NIN slip as verified identity. Use references to secure external cases, never the full NIN in audit notes.

Submission locks uploads. Reviewers can begin review, request changes, approve or reject. User withdrawal also applies after approval. Approval establishes adult eligibility and permits KYC-dependent features only when their other checks pass. Withdrawal/revocation removes adult eligibility and suspends service listings. Payout requests and approval/payment transitions recheck approved KYC. No bank-transfer provider or bank-ownership lookup is connected.

## Access and file controls

The `verification-private` Storage bucket is private, limited to 4 MiB JPEG/PNG/WebP images, with no browser storage policies. The three KYC tables have RLS and no browser grants. Edge routes verify the user and enforce ownership; staff routes enforce MFA and staff role. Service-only RPCs enforce transitions and evidence completeness again in the database.

Uploads reserve opaque server paths and return a signed upload token valid for two hours. A completion call downloads the file and checks exact length and raster signature. These checks are not malware scanning, image decoding, liveness or document authentication. Add an appropriate scanner/decoder pipeline if required before public launch; arbitrary PDF/SVG uploads are not accepted.

Document reads require a stated reason and produce an audited 60-second signed URL. The modal clears on timeout, closing or backgrounding. A screenshot or downloaded copy cannot be remotely revoked; reviewers must follow the operator's access policy. Users cannot read another applicant's evidence.

## Retention and maintenance

Drafts expire after seven days. Submitting or resubmitting sets a thirty-day evidence retention date. Replaced, withdrawn and expired files are removed by the scheduled maintenance function, and DOB is cleared after retention. Minimal application/consent/decision metadata, external case references and access audit events remain; define and implement an operator-approved schedule for those records and backups before public launch.

The worker waits at least 130 minutes after a document's reservation before deleting its bytes, outlasting the two-hour upload token so it cannot recreate a deleted object. Cron runs every fifteen minutes, processing up to 100 document candidates plus 100 durable deletion-queue paths per run. Backlogs or failures extend deletion time; monitor and rerun rather than promising an exact deletion deadline. Files are deleted using the Storage API, not SQL deletion from storage metadata. Cascaded account/application deletion places remaining paths in a durable cleanup queue.

Migration `20261018233417_private_kyc_storage_retention.sql` installs pg_cron/pg_net and creates Vault entries `signal_kyc_retention_token` and `signal_kyc_project_url`. Only a SHA-256 token hash is stored in app_private. The token stays inside Vault/service execution and is not an app variable. The endpoint handles maintenance authentication itself; its gateway JWT setting is false while user routes still verify their session in-handler.

For a new Supabase project, use the owner's CLI migration/deployment process. Update the Vault project URL to that project's URL before enabling its schedule; the packaged migration points at the connected project. Deploy `kyc-api` and check that `signal-kyc-retention` is active. Never export maintenance/service secrets into GitHub public variables or app assets. Check cron job history, pg_net HTTP responses, Edge logs, removal/failure counts, cleanup backlogs and Storage usage. Exercise deletion with synthetic evidence before collecting real documents.

The connected maintenance endpoint returned HTTP 200 with zero removals/failures during its empty-queue check. This does not certify a loaded production cleanup run. Access controls and workflow use synthetic fixtures in tests; no real NIN or identity documents were used.

## Operator readiness

The connected project uses an EU hosting region. The app discloses that location, evidence retention and the consequences of consent withdrawal. The website still labels its notice as a development summary: supply the operator's legal identity, purposes/lawful bases, monitored contact, vendor/transfer arrangements, complete retention and rights procedures before public collection. No claim of regulatory approval or compliance certification is made.
