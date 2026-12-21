# Account settings, verification and withdrawals

## Personal contacts

Account settings now include a private contact email and a direct/WhatsApp number. Either field can be blank, including a phone-only record. Phone formats are checked in the app; country-code format such as `+234 801 234 5678` is recommended. Saving a number does not prove ownership or that WhatsApp is registered on it.

Contact numbers are stored in `private_contact_details`, not Supabase Auth's phone field. No SMS or WhatsApp OTP is requested by this form. OTP login, signup confirmation, recovery and security codes use the account email. A user's own contact row is protected with RLS. Proposal-specific consent controls provider access; updating contacts revokes previous proposal consents. Account login email is not copied into contact-sharing settings automatically.

## Passwords

Signed-in Change password checks that the two new-password fields match, verifies the current password using a separate temporary Auth session, and updates the existing main session without downgrading its MFA level. The temporary password-check session is revoked after the attempt. Inputs clear after the attempt. The form also supports Supabase's reauthentication nonce for older sessions; add the Reauthentication email template from `supabase/templates/reauthentication.html`.

Forgot password sends an email recovery code, verifies it in an isolated session, updates the password and transfers the session to the app only after success. Users who have only used passwordless signup/sign-in can use recovery to set their first password. Configure SMTP and the provided templates before relying on delivery. Test against your actual Supabase password, secure-change and MFA settings; fixture tests cannot certify that configuration. Other sessions are not explicitly signed out by the app after a password change; Supabase's configured token/session behavior still applies.

## Current KYC scope

Users can now submit private portrait, NIN evidence and state evidence. Artisans and traders also submit trade/business proof and a workplace or work-sample photo. State of origin and residence are distinct claims. A residence document does not establish state origin. See [KYC operations](KYC-OPERATIONS.md) for accepted evidence examples, controls and retention.

An independent admin or support reviewer with authenticator MFA checks evidence externally, records case references and approves or requests changes. Uploads alone do not establish identity authenticity, citizenship, residence, occupation or liveness. No NIMC/provider verification service is integrated. Do not approve based only on readable uploads or send NIN details through community messages.

Approved KYC is required for payout requests and for approval/payment transitions, alongside the existing adult, destination and balance checks. Service publication requires approved artisan/trader KYC. Withdrawing consent or revoking approval removes adult eligibility and suspends service listings. Document deletion does not itself erase the minimal decision/audit record.

## Current withdrawal workflow

1. Approved rewards enter the ledger after the campaign funding/work-review process.
2. The user needs approved KYC, independently verified adult eligibility, a verified payout destination and at least ₦100 of available approved rewards.
3. The user requests an amount up to the available balance. The database locks the user's record and reserves the requested amount so another request cannot spend the same funds.
4. Finance reviews the request. Staff cannot review their own payouts. Approval keeps funds reserved; it does not transfer money.
5. A staff member makes the actual transfer outside this app through the approved payment process and reconciles it. Only then should finance record the payment reference and mark the approved request paid.
6. Marking paid debits the ledger once. Repeating a paid decision fails. Rejecting a pending request releases its reservation.

The minimum is enforced at ₦100 in the database. The UI additionally caps the amount at available balance and disables the request button if the balance is below the minimum or required verification/destination is missing. The database rechecks all conditions, regardless of the UI.

No payment provider is connected, so this release does not send bank transfers or automatically validate bank details. Destinations are recorded by authorised finance staff using an externally verified reference and masked label. Real funding, destination ownership, transfer failure/reconciliation and concurrent-session testing remain launch requirements. Never mark a request paid just to clear the queue.

## Verification evidence

- Browser fixtures exercise contact save and reload, phone-only records, invalid number denial, no phone OTP, password mismatch and wrong-current-password rejection, successful password change, verification display and withdrawal amount/balance gates.
- Existing browser fixtures exercise password/email-code login, signup confirmation, recovery failure/success, session persistence, sign-out, staff MFA and interaction preferences.
- Embedded PostgreSQL checks cover private-contact ownership, independent verification, revocation and withdrawal denial, minimum withdrawal, balance reservation, disabled destinations, approval-before-payment and duplicate-payment prevention.
- These are not real Gmail delivery tests, real KYC reviews, bank transfers or an Android device test. Follow START-HERE.md for the remaining hosted and device checks.
