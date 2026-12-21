# Email-code update — 0.6.7

Added manual email-code sign-in for existing accounts using Supabase Auth, with `shouldCreateUser:false`. No client-generated code, custom OTP database or Node.js service was added. Wrong/expired-code responses keep the user signed out. Existing signup confirmation, password sign-in/recovery and staff authenticator requirements remain.

Added the Magic Link code template and Gmail SMTP instructions. SMTP sender authentication and delivery must still be configured in Supabase using the mailbox owner's App Password. No live Auth configuration, database schema, Edge Function or administrator-role change was made. No actual email was sent.

The production web build and Android sync pass under Deno. The updated auth browser regression verifies the OTP request, no implicit account creation, denial on invalid/expired-code responses and a successful session. Staff MFA browser regression also passes. Those Auth responses are fixtures; actual expiry, code reuse, email delivery and Auth limits need live checks after SMTP setup.

The APK build workflow and remaining limits from RELEASE-0.6.6.md continue to apply. Native APK compilation and physical-device testing remain unverified.
