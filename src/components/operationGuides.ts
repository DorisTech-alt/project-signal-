export type OperationGuide = { key: string; title: string; paragraphs: string[] };
export const operationGuides: OperationGuide[] = [
  {
    "key": "requests",
    "title": "Requests and offers",
    "paragraphs": [
      "Describe the problem in at least 12 characters, choose a broad area and the closest category. Budget and timing are optional. Keep names, contact details, exact addresses and sensitive information out. Review the draft, confirm the age and submission terms, then submit. A successful submission gives you a reference and stays private during review.",
      "Browse approved summaries in Explore. Read each offer’s price, scope, exclusions, availability, capacity, cancellation terms and expiry. Interest is not an order or purchase. Choose separately whether to share contact details with that provider.",
      "Start with a real situation or recent experience. You can skip budget and timing. Please do not include names, phone numbers, exact addresses, health details or other sensitive information.",
      "A live service should show providers only an approved, privacy-protected summary. Even repeated interest is not an order, sale or promise that a service will be delivered.",
      "An offer summary must represent at least five eligible people. A reviewer also checks whether someone could still be identified. If group membership changes, the summary is removed until it is checked again. This minimum does not guarantee anonymity.",
      "Read the full terms below. Confirm delivery arrangements with the provider through an approved channel before proceeding.",
      "Scope, exclusions, availability, capacity and cancellation terms all matter. Check disclosures carefully before expressing interest.",
      "Provider data is returned only for the authenticated account, and the server checks approved profile ownership again during every contact access.",
      "This can mean the account has no approved provider profile or that its proposals are no longer published, expired, or linked to a safe demand summary. Only currently eligible, published proposals appear here.",
      "Describe a need without sharing private details. A reviewer may group similar requests into an anonymous summary. Providers can submit offers with terms you can review. Choose whether to express interest and share contact details; interest is not an order."
    ]
  },
  {
    "key": "account",
    "title": "Profile and preferences",
    "paragraphs": [
      "Choose a contact email and a number for direct calls or WhatsApp. These details stay private until you authorise sharing for a specific proposal.",
      "Include your country code. This number is for contact only; no SMS or WhatsApp OTP is sent. Saving it does not verify number ownership."
    ]
  },
  {
    "key": "security",
    "title": "Device unlock, passwords and authenticator",
    "paragraphs": [
      "After five minutes without activity, your account locks and private screens close. On Android, choose Unlock with device to use a fingerprint, supported face unlock, or the device PIN/pattern/password. Set up a screen lock in Android settings first. Cancelling keeps the account locked. App restart also locks an existing session. Device unlock resumes an existing valid session; it cannot replace initial login, email verification, or the staff authenticator. Choose Sign in again to end the local session and log in normally. Explicit Sign out always requires normal login. Other browsers require normal login after the inactivity lock.",
      "Open Account → Security to change your password or manage your authenticator. Confirm your current password before choosing a new one. If a security code is requested, send it to your account email and enter the latest code before retrying. Password changes require another login and device verification.",
      "For staff access, set up an authenticator, add its private QR code in your authenticator app, verify a code and open Staff tools. Keep the setup key and codes private."
    ]
  },
  {
    "key": "verification",
    "title": "Identity evidence and privacy",
    "paragraphs": [
      "Identity, state and business evidence can be submitted privately below. Approval and payout destinations require independent staff review. Do not send identity documents, BVN, NIN or bank credentials in community posts or messages.",
      "Withdrawals use approved rewards and a verified payout destination. The minimum is ₦100. Finance reviews each request and records the payment reference after transfer; approval alone does not mean payment has been sent.",
      "Identity: a clear portrait and readable NIN evidence. A photo is not a biometric liveness check. Staff must verify identity through an authorised process before approval.",
      "State of origin: an LGA/state-issued certificate of origin or indigeneship. Residence: a residency certificate, or suitable tenancy/utility evidence reviewed against your claim. Residence and origin are different checks; these do not establish nationality.",
      "Artisans and service providers: apprenticeship/training or trade-association evidence, plus a photo of your workspace or completed work. Traders: a stall/shop permit, market-association letter or registration evidence, plus a shop or trading-activity photo. CAC evidence is an option for registered businesses; informal businesses can use the other review routes.",
      "Upload only your own evidence or images you are authorised to share. Avoid unrelated people and bank details. Photos must be JPEG, PNG or WebP, up to 4 MB each. No OTP is sent to a contact phone number.",
      "Project Signal uses these documents for identity, eligibility, state and business review. They are held privately in Supabase's connected EU region and are available only through audited, time-limited staff access. Draft documents expire after 7 days; submitted documents after 30 days. Superseded and withdrawn files are queued for deletion, with a safety delay for outstanding upload links. Minimal application and audit records remain for account decisions. Use Privacy & controls to request access, correction or deletion. Do not upload NIN documents into posts, messages or public profiles.",
      "Confirm your identity and your state claim. Artisans, service providers and traders also need evidence of their work or business. The same requirements apply to everyone."
    ]
  },
  {
    "key": "messages",
    "title": "Messages and photos",
    "paragraphs": [
      "Showing up to 30 messages. Updates every 30 seconds while this conversation is visible. Photos expire after 90 days.",
      "12 messages/minute, 120/hour. Photos are resized; 2 MB per prepared image, 10/hour and 30/day across chat and news.",
      "Join an approved professional community to access its chat. Group membership does not certify a professional licence."
    ]
  },
  {
    "key": "notifications",
    "title": "Notifications and phone alerts",
    "paragraphs": [
      "In-app updates work without device permission. Android push requires Firebase, notification permission and Google Play services. Delivery may be delayed by battery or network settings.",
      "Open Notifications to read updates or mark them as read. Use Refresh inbox or Retry when needed. Older notifications opens the next page. In the Android app, open Device notifications, enable them and allow system permission. The inbox remains available when phone notifications are disabled."
    ]
  },
  {
    "key": "privacy",
    "title": "Privacy requests and contact sharing",
    "paragraphs": [
      "Use Privacy & controls to request access, correction or deletion. Explain corrections in the form. A received request is tracked for review; it does not immediately export information or delete an account.",
      "Contact sharing applies only to the named proposal, purpose, selected contact fields and expiry. Updating private contact details revokes earlier consent. You can revoke it at any time. Provider access is rechecked and audited.",
      "Review the actual published offer first. Your contact details are stored separately and stay private unless you grant permission for this proposal.",
      "Enter the address you choose to share. It may differ from your account email. Editing these details revokes active proposal consents so an old approval never silently applies to a new contact address.",
      "This choice applies only to the provider behind this exact proposal, for discussing this offer. It does not create an order or give access to your account credentials.",
      "Consent is tied to this exact proposal, a stated purpose, a selected scope and an expiry. Updating contact details revokes active consent.",
      "Provider access is rechecked against current proposal and privacy status and written to the audit log. A consent record does not guarantee that access will remain available.",
      "Select a proposal to ask the server for one audited contact access. It will not return details without valid consent and current eligibility.",
      "Do not export contact details into lead lists, sell them, share them with third parties or use them for unrelated marketing. Each request is checked by the database and audited. A successful provider login alone does not authorise access.",
      "Use this route to request access to your information, correction, or deletion. Our support team reviews and handles each request."
    ]
  },
  {
    "key": "staff",
    "title": "Staff reviews and account access",
    "paragraphs": [
      "Reviewing uploads alone does not verify NIN authenticity, origin or business activity. Complete the independent checks and record external case references. Never approve yourself or paste full NIN numbers into review notes.",
      "Complete the actual export, correction or deletion through the approved operating process before marking a request complete.",
      "Use this only after checking evidence through the approved verification process. Do not upload identity documents, bank numbers or passwords here. You cannot verify yourself.",
      "Reports go to the review team. Only share details needed to explain the problem; do not include passwords or private contact information."
    ]
  },
  {
    "key": "services-details",
    "title": "Services — detailed guide",
    "paragraphs": [
      "Your listing stays private until a moderator approves it. Do not add your home address, personal phone number or sensitive information here."
    ]
  },
  {
    "key": "communities-details",
    "title": "Communities — detailed guide",
    "paragraphs": [
      "Read each community's rules before joining. Posts are available only to active members. Report harmful content through Trust & Safety."
    ]
  },
  {
    "key": "news-details",
    "title": "News — detailed guide",
    "paragraphs": [
      "Stories appear here only after editorial review. Corrections remain labelled; retracted stories retain a withdrawal notice.",
      "Your submission is private until editorial approval. Approved story photos may be shown to signed-in readers. Upload only images you have permission to publish. Include a reliable source and avoid naming private individuals unless there is a clear public-interest reason."
    ]
  },
  {
    "key": "earn-details",
    "title": "Earn — detailed guide",
    "paragraphs": [
      "Campaigns are shown only after the full budget is confirmed and the campaign is approved. Never pay a fee to unlock a reward.",
      "This creates a draft only. The full budget must be independently confirmed by finance staff, and another reviewer must approve it before participants can apply. Rewards are not guaranteed income.",
      "The available amount excludes funds reserved for pending payouts. Payment requires finance approval and reconciliation."
    ]
  },
  {
    "key": "crypto-details",
    "title": "Campaign links — detailed guide",
    "paragraphs": [
      "Project Signal does not provide a wallet, hold crypto, or ask for your recovery phrase. Never send funds to claim a listing, and verify the website independently before connecting a wallet.",
      "Use the organisation's own website. A different moderator must approve the link before it appears publicly. Never ask users for recovery phrases or claim fees."
    ]
  },
  {
    "key": "help-connection-problems",
    "title": "Connection problems",
    "paragraphs": [
      "If a section cannot load, check your internet connection and choose Retry. An empty list means no approved items are available. If account features ask you to sign in again, open Account and verify your email code."
    ]
  },
  {
    "key": "help-creating-an-account",
    "title": "Creating an account",
    "paragraphs": [
      "Choose Sign up and enter your name, email address and password. Enter the email code to verify your address and complete registration. Any supported email provider can be used."
    ]
  },
  {
    "key": "help-logging-in",
    "title": "Logging in",
    "paragraphs": [
      "Enter your email and password. A new installation or browser also needs a code from your email. Verified devices are remembered for up to 30 days. Clearing app data, reinstalling, changing your password or trust expiry requires verification again. Staff still need their authenticator for staff tools."
    ]
  },
  {
    "key": "help-my-code-has-not-arrived",
    "title": "My code has not arrived",
    "paragraphs": [
      "Check your email address and spam folder. Wait for the resend timer, then request another code. Use the latest code. Delivery and expiry depend on the email service settings."
    ]
  },
  {
    "key": "help-setting-or-resetting-a-password",
    "title": "Setting or resetting a password",
    "paragraphs": [
      "Choose Forgot password and enter your account email. Verify the recovery code before choosing a new password, then log in. Existing email-only members can use this flow to set their first password."
    ]
  },
  {
    "key": "help-phone-numbers-and-privacy",
    "title": "Phone numbers and privacy",
    "paragraphs": [
      "Your phone or WhatsApp number is optional contact information. Login codes go to your email. Manage contact sharing and account data from Privacy & controls."
    ]
  },
  {
    "key": "help-account-verification",
    "title": "Account verification",
    "paragraphs": [
      "Some posting, messaging and payment actions require independent verification. Submit identity, state and any trade or business evidence from Account. Uploads alone do not prove authenticity."
    ]
  },
  {
    "key": "help-keeping-your-account-safe",
    "title": "Keeping your account safe",
    "paragraphs": [
      "Keep codes and passwords private. Staff will never ask for them. Protect your email account, use a unique password, and enrol an authenticator for staff access."
    ]
  },
  {
    "key": "help-early-access",
    "title": "Early access",
    "paragraphs": [
      "This release is still being tested. Service availability, email delivery and device notifications depend on the configured services. Rewards and transfers require review; they are not guaranteed income."
    ]
  }
];
export function openGuide(topic:string) { window.dispatchEvent(new CustomEvent('signal:help-topic',{detail:topic})); }
