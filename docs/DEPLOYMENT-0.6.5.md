# Deployment evidence — Project Signal 0.6.5

18 October 2026. Connected project: `gnzjjlwkzouppyrmxtoq`, PostgreSQL 17.11, eu-west-1.

## Completed

- Initialised the empty connected database without replacing existing application data.
- Applied six migrations: secure foundation, default privileges, product domains, operational hardening, production controls and active staff MFA.
- Deployed all 20 functions. Nineteen require gateway JWT checks and handler session validation. The public feed authenticates the app key and independently validates any supplied user session; it intentionally permits anonymous browsing of public feeds.
- Connected the frontend with the public project URL and publishable key. No service secret was copied into client files.
- Added account suspension, audited staff role management, privacy-request review/fulfilment recording, manual independently evidenced adult/destination verification, and authenticator setup/challenge interfaces.
- Added active session/confirmed email checks, server-side MFA factor checks, per-user/action limits, bounded input streams, role checks, atomic creation quotas, transactional audit triggers and foreign-key indexes.
- Replaced owner-privileged public views with service-only invoker views behind a feed allowlist. Private-schema RLS helper predicates are not exposed as public RPCs.
- Matched local migration filenames to the hosted migration history so future CLI operations do not attempt to replay the original migrations.

## Verification

| Check | Result |
| --- | --- |
| Deno database regressions | 58 assertions pass using embedded PostgreSQL; Auth tables are contract stubs |
| HTTP/security helper regressions | 25 assertions pass, including MFA gates, fail-closed rate checks and Retry-After |
| Deno native check | All 20 function entrypoints pass |
| Frontend build | Semantic check and production bundle pass under Deno |
| Capacitor sync | Passes under Deno; Android SDK compilation is not verified |
| Live database checks | 45 public app tables have RLS; zero owner-privileged public views; service-only feed and limiter grants verified |
| Live token bucket | Capacity, rejection after exhaustion, positive retry delay and RPC isolation pass inside a rolled-back database probe |
| Live pgTAP catalog checks | Four assertions pass with no failures; temporary test objects rolled back |
| Live HTTP | Public news 200; invalid feed 400; member-only anonymous feed 403; unauthenticated product API 401; unapproved origin 403 |
| Public browser flows | Live feeds, native HTTPS origin, navigation/back, draft review and connected sign-in render at 320/390/1440 widths; no runtime exceptions |
| Staff browser flows | Mocked session/MFA upgrade, staff refresh and administration forms pass; this is not a real hosted admin sign-in |
| Security advisor | Zero errors and zero warnings; 17 informational server-only/no-browser-policy notices |
| Performance advisor | No missing foreign-key index findings; unused-index notices remain expected for a new database |

The full legacy RLS pgTAP suite could not be completed through the connector: two requests returned `Invalid or expired requestState`. Do not interpret the four catalog checks as coverage of that full suite. A 180-request HTTP probe remained below the effective refill rate on this network and returned 200 throughout; it does not establish a load threshold or demonstrate HTTP throttling under saturation. Rate rejection is established by the database probe and the HTTP-helper tests, and persistent live counters confirm that feed requests consume the shared limiter.

Auth settings observed: email sign-up enabled, email confirmation required, anonymous sign-in disabled, phone/OAuth providers disabled. Zero user accounts exist. No test user, default password, bootstrap administrator or fake verification was created in the hosted project.

## Rate policies

Token buckets allow an initial burst up to capacity and then refill continuously. They are not fixed-calendar windows.

| Scope | Capacity | Refill period |
| --- | ---: | ---: |
| Signed-in account across app functions | 120 | 60 seconds |
| Account writes | 30 | 60 seconds |
| Staff operations | 60 | 60 seconds |
| Public feed, shared global budget | 6,000 | 60 seconds |
| Feed visitor/account | 120 | 60 seconds |
| Service-listing submissions | 5 | 1 hour |
| News submissions | 5 | 1 day |
| Campaign drafts | 5 | 1 day |
| Payout requests | 5 | 1 hour |
| Community posts | 10 | 1 hour |
| Service messages | 30 | 60 seconds |

Additional rolling quotas/slot/balance checks run in database transactions. Rate-limit infrastructure failures return 503 and do not permit the action. Denied requests return 429 and Retry-After. Stale token-bucket records are opportunistically pruned after seven days in bounded batches. Visitor IP hints are not treated as an authentication credential; the global feed budget remains the fallback protection.

Supabase Auth endpoints have their own provider-managed limits. CAPTCHA, password policy, Auth rate configuration, SMTP deliverability and abuse monitoring were not changed through this connector and require dashboard review. The app limiter is not a replacement for gateway/WAF or volumetric DDoS protection.

## Required before public launch

1. Create and confirm the owner's account, assign its initial administrator role, enrol MFA, and test real requester/provider/moderator/support/finance accounts end to end. No administrator identity was supplied.
2. Configure the real website/Auth redirect URLs and monitored SMTP/recovery flow. The native app has no verified universal-link/password-recovery journey yet. Publish a monitored support/privacy address.
3. Approve the independent adult/destination verification procedure and staff it. Manual records require evidence references; no external verification or payment vendor integration is implied.
4. Test real sponsor funding reconciliation and payouts, operational privacy export/deletion, staff review/appeal procedures and independent concurrent database sessions.
5. Finish provider-owned listing editing/withdrawal, news resubmission, long-history pagination and notification/preferences where required for the launch scope. Do not advertise unavailable capabilities.
6. Compile/sign the Android release, perform clean-install/upgrade and physical-device/back/keyboard/accessibility tests, and verify release checksums. Download links remain disabled until an actual release exists.
7. Establish backup/restore evidence, incident monitoring and staff ownership. The advisor check does not certify application correctness or operational readiness.

The deployed backend is operational and hardened for the implemented scope. This package is not a certification that every business workflow or public-release requirement is complete.

## Intentional advisor notices

Server-only tables have RLS enabled and no browser policies, and browser grants are revoked. Do not add permissive policies to suppress the informational notices. [Advisor explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
