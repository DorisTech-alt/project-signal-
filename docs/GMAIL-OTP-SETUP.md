# Email codes through Gmail

## What the app does

Signup collects name, email and password, then asks for the confirmation code. Any email provider may be used. Login collects email and password; new installations and browsers must also enter an email code. Known installations are remembered on the server for up to 30 days. Password changes invalidate remembered trust. Supabase generates and verifies codes; Gmail SMTP only delivers them. Staff still need their authenticator for staff tools.

Recovery uses email → recovery code → new password and confirmation, then returns to login. Preliminary password and OTP sessions are isolated from the main app. Deploy the device verification backend before testing; see [device verification](AUTH-DEVICE-VERIFICATION.md).

## Connect your Gmail account

1. Turn on Google 2-Step Verification for the Gmail account that will send mail.
2. Open [Google App Passwords](https://myaccount.google.com/apppasswords), if available for that account, and create a password named Project Signal SMTP. Account policies or Advanced Protection may prevent this option.
3. Open the connected [Supabase project's SMTP settings](https://supabase.com/dashboard/project/gnzjjlwkzouppyrmxtoq/auth/smtp). Enable custom SMTP and enter the values below. Enter the App Password directly in that dashboard; never send it in chat, place it in GitHub variables or add it to an APK.

| Setting | Value |
| --- | --- |
| Sender email | The Gmail address you authenticate with |
| Sender name | Project Signal |
| Host | `smtp.gmail.com` |
| Port | `465` (SSL/TLS) |
| Username | Your full Gmail address |
| Password | The dedicated Google App Password |

Use your intended sending mailbox; the administrator email does not have to be the sender. No SMTP credentials have been provided or configured by this source update.

## Configure code emails and limits

Under Supabase Authentication email templates, paste the corresponding file:

| Template in Supabase | File |
| --- | --- |
| Confirm signup | `supabase/templates/confirmation.html` |
| Magic Link | `supabase/templates/magic-link.html` |
| Reset password | `supabase/templates/recovery.html` |
| Reauthentication | `supabase/templates/reauthentication.html` |

Enable **Confirm email** for the Email provider in Supabase Authentication. Keep email/password signup enabled. Each template uses `{{ .Token }}`. A link-only template will not show the code required by the app. Configure **Email OTP expiration** to a short period such as 600 seconds and keep the resend interval at least 60 seconds. These are recommended settings; they have not been applied to the hosted project here. Configure Supabase Auth's email/IP rate limits to stay below your mailbox capacity and enable supported bot protection when appropriate. The app's resend cooldown is a convenience; Supabase's server-side Auth limits enforce abuse protection. The database-backed app API limits are separate.

Gmail has daily sending limits and can temporarily block delivery. Your regular mail and all signup, sign-in, recovery and resend messages use that mailbox's capacity. Supabase also imposes its own Auth email limits; custom SMTP does not remove those. Existing Gmail may avoid a separate email-vendor subscription at low volume, but this does not eliminate Supabase, hosting or operational costs. Do not treat a personal mailbox as unlimited transactional delivery capacity.

## Verify delivery

After saving settings, use a dedicated test account and a mailbox you control:

1. Create an account, receive its confirmation email and enter the code on **Check your email**.
2. Sign out and log in with email/password on the same installation: no extra code should be needed. Use another browser or cleared installation data and confirm it asks for an email code.
3. Confirm a wrong code fails, an expired code fails and a consumed code cannot be reused. Use the configured expiry rather than assuming the recommended value was saved.
4. Confirm rapid resend requests are limited by Supabase even if the UI is bypassed.
5. Test recovery, delivery to a non-Gmail mailbox, spam placement and staff MFA enforcement.

Mocked browser tests cover name/email/password registration, confirmation, password login, new-device email verification, remembered devices, failed backend denial, invalid codes, recovery and staff flows. Actual Gmail delivery, code expiry/reuse enforcement and hosted Auth rate-limit behavior still require the above live checks. No email has been sent as part of this package update.

References: [Supabase passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless), [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [Google App Passwords](https://support.google.com/accounts/answer/185833), [Gmail sending limits](https://support.google.com/mail/answer/22839).
