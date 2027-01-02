import { readFile, readdir, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
let app = await readFile(new URL('src/App.tsx', root), 'utf8') + await readFile(new URL('src/components/ProductWorkspace.tsx', root), 'utf8') + await readFile(new URL('src/components/productHelp.tsx', root), 'utf8');
app += await readFile(new URL('src/components/operationGuides.ts', root), 'utf8');
const cryptoComingSoon = await readFile(new URL('src/components/CryptoComingSoon.tsx', root), 'utf8');
app += cryptoComingSoon;
app += await readFile(new URL('src/components/NeedCreateFlow.tsx', root), 'utf8');
const client = await readFile(new URL('src/lib/supabase.ts', root), 'utf8');
const service = await readFile(new URL('src/services/signalApi.ts', root), 'utf8');
const reportService = await readFile(new URL('src/services/reportApi.ts', root), 'utf8');
const reportFunction = await readFile(new URL('supabase/functions/submit-report/index.ts', root), 'utf8');
const publicFeed = await readFile(new URL('src/services/publicFeed.ts', root), 'utf8');
const proposalService = await readFile(new URL('src/services/proposalApi.ts', root), 'utf8');
const contactService = await readFile(new URL('src/services/contactApi.ts', root), 'utf8');
const providerService = await readFile(new URL('src/services/providerApi.ts', root), 'utf8');
const privacyService = await readFile(new URL('src/services/privacyApi.ts', root), 'utf8');
const main = await readFile(new URL('src/main.tsx', root), 'utf8');
const indexHtml = await readFile(new URL('index.html', root), 'utf8');
const capacitorConfig = await readFile(new URL('capacitor.config.ts', root), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const packageLock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'));
const landingPackageJson = JSON.parse(await readFile(new URL('web/landing/package.json', root), 'utf8'));
const sponsorPackageJson = JSON.parse(await readFile(new URL('web/sponsor/package.json', root), 'utf8'));
const adminPackageJson = JSON.parse(await readFile(new URL('web/admin/package.json', root), 'utf8'));
const migration = await readFile(new URL('supabase/migrations/20261018221340_secure_foundation.sql', root), 'utf8');
const hardeningMigration = await readFile(new URL('supabase/migrations/20261018221342_default_privilege_hardening.sql', root), 'utf8');
const hardeningTests = await readFile(new URL('supabase/tests/rls_hardening_test.sql', root), 'utf8');
const productMigration = await readFile(new URL('supabase/migrations/20261018221344_product_domains.sql', root), 'utf8');
const productTests = await readFile(new URL('supabase/tests/product_domains_test.sql', root), 'utf8');
const communityMigration = await readFile(new URL('supabase/migrations/20261104040507_professional_communities.sql', root), 'utf8');
const migrationFiles = await readdir(new URL('supabase/migrations/', root));
const obsoleteMigrationFiles = [
  '20261024100000_professional_communities.sql',
  '20261104000000_community_category_revoke.sql',
  '20261104020000_admin_only_audit_log.sql',
  '20261105000000_owner_workflows.sql',
];
const databaseScript = await readFile(new URL('scripts/test-database.mjs', root), 'utf8');
const deployScript = await readFile(new URL('scripts/deploy-backend.mjs', root), 'utf8');
const deploymentGuardTest = await readFile(new URL('scripts/test-backend-deployment.mjs', root), 'utf8');
const deployPgliteTest = await readFile(new URL('scripts/test-deploy-pglite.mjs', root), 'utf8');
const backendWorkflow = await readFile(new URL('.github/workflows/backend.yml', root), 'utf8');
const kycCorrectionMigration = await readFile(new URL('supabase/migrations/20261222170000_kyc_document_correction.sql', root), 'utf8');
const notificationCategoryMigration = await readFile(new URL('supabase/migrations/20261222190000_notification_category_channels.sql', root), 'utf8');
const productService = await readFile(new URL('src/services/productApi.ts', root), 'utf8');
const backendReadme = await readFile(new URL('supabase/README.md', root), 'utf8');
const edgeFunctions = await readdir(new URL('supabase/functions/', root), { withFileTypes: true });
const svgFiles = (await readdir(new URL('design/figma-import/', root))).filter((name) => name.endsWith('.svg'));
const envExample = await readFile(new URL('.env.example', root), 'utf8');
const testSql = await readFile(new URL('supabase/tests/rls_test.sql', root), 'utf8');
const releaseMeta = JSON.parse(await readFile(new URL('website/release.json', root), 'utf8'));
const websiteJs = await readFile(new URL('website/assets/site.js', root), 'utf8');
const websiteHtml = await readFile(new URL('website/index.html', root), 'utf8');
const websitePrivacy = await readFile(new URL('website/privacy.html', root), 'utf8');
const websiteReleaseNotes = await readFile(new URL('website/release-notes.html', root), 'utf8');
const websiteReleaseTest = await readFile(new URL('scripts/test-website-release.mjs', root), 'utf8');
const sponsorHtml = await readFile(new URL('web/sponsor/index.html', root), 'utf8');
const sponsorMain = await readFile(new URL('web/sponsor/src/main.tsx', root), 'utf8');
const adminHtml = await readFile(new URL('web/admin/index.html', root), 'utf8');
const adminMain = await readFile(new URL('web/admin/src/main.tsx', root), 'utf8');
const adminSecurity = await readFile(new URL('web/admin/src/components/AccountSecurity.tsx', root), 'utf8');
const privacyRequestFunction = await readFile(new URL('supabase/functions/submit-privacy-request/index.ts', root), 'utf8');
const providerListFunction = await readFile(new URL('supabase/functions/get-provider-proposals/index.ts', root), 'utf8');
const studentDirectoryMigration = await readFile(new URL('supabase/migrations/20261221010000_student_registration_directory.sql', root), 'utf8');
const studentVerificationMigration = await readFile(new URL('supabase/migrations/20261222010000_student_academic_verification.sql', root), 'utf8');
const studentVerificationPanel = await readFile(new URL('src/components/StudentVerificationPanel.tsx', root), 'utf8');
const studentVerificationReview = await readFile(new URL('web/admin/src/components/StudentVerificationReview.tsx', root), 'utf8');
const studentVerificationService = await readFile(new URL('src/services/studentVerificationApi.ts', root), 'utf8');
const productFunction = await readFile(new URL('supabase/functions/product-api/index.ts', root), 'utf8');
const publicFeedFunction = await readFile(new URL('supabase/functions/public-feed/index.ts', root), 'utf8');
const sponsorMigration = await readFile(new URL('supabase/migrations/20261223010000_sponsor_portal.sql', root), 'utf8');
const messagingFunction = await readFile(new URL('supabase/functions/messaging-api/index.ts', root), 'utf8');
const desk = await readFile(new URL('web/admin/src/components/ReviewDesk.tsx', root),'utf8');
const apkSponsor = await readFile(new URL('src/components/SponsorPortalScreen.tsx', root),'utf8');
const sponsorService = await readFile(new URL('web/sponsor/src/services/productApi.ts', root),'utf8');
const sponsorScreen = await readFile(new URL('web/sponsor/src/components/SponsorPortalScreen.tsx', root), 'utf8');
const sponsorReviewPanel = await readFile(new URL('web/admin/src/components/SponsorReviewPanel.tsx', root), 'utf8');
const sponsorBrowser = await readFile(new URL('tests/browser-sponsor.mjs', root), 'utf8');
const feedService = await readFile(new URL('src/services/feedApi.ts', root), 'utf8');
const institutionService = await readFile(new URL('src/services/institutionApi.ts', root), 'utf8');
const denoTasks = await readFile(new URL('deno.json', root), 'utf8');
const androidCi = await readFile(new URL('.github/workflows/android.yml', root), 'utf8');
const settingsToggle = await readFile(new URL('src/components/SettingsToggle.tsx', root), 'utf8');
const onboarding = await readFile(new URL('src/components/Onboarding.tsx', root), 'utf8');
const sessionGuard = await readFile(new URL('src/components/SessionGuard.tsx', root), 'utf8');
const mainActivity = await readFile(new URL('android/app/src/main/java/ng/projectgoke/app/MainActivity.java', root), 'utf8');
const androidAppGradle = await readFile(new URL('android/app/build.gradle', root), 'utf8');
const androidStrings = await readFile(new URL('android/app/src/main/res/values/strings.xml', root), 'utf8');
const androidJavaFiles = (await readdir(new URL('android/app/src/main/java/ng/projectgoke/app', root))).filter((name) => name.endsWith('.java')).sort();
const androidJavaSources = await Promise.all(androidJavaFiles.map((name) => readFile(new URL(`android/app/src/main/java/ng/projectgoke/app/${name}`, root), 'utf8')));
const legacyJavaPathExists = await stat(new URL('android/app/src/main/java/ng/projectsignal/app', root)).then(() => true, () => false);
const apkThemeStyles = await readFile(new URL('android/app/src/main/res/values/styles.xml', root), 'utf8');
const signalColors = await readFile(new URL('android/app/src/main/res/values/signal_colors.xml', root), 'utf8');
const androidManifest = await readFile(new URL('android/app/src/main/AndroidManifest.xml', root), 'utf8');
const taxonomyMigration = await readFile(new URL('supabase/migrations/20261224010000_community_taxonomy.sql', root), 'utf8');
const uxPolish = await readFile(new URL('src/styles/ux-polish.css', root), 'utf8');
const stylesCss = await readFile(new URL('src/styles.css', root), 'utf8');
const reporterMigration = await readFile(new URL('supabase/migrations/20261224020000_news_reporter_group.sql', root), 'utf8');
const profileMigration = await readFile(new URL('supabase/migrations/20261224030000_profile_expansion.sql', root), 'utf8');
const profileAvatarMigration = await readFile(new URL('supabase/migrations/20261226020000_profile_avatar_storage.sql', root), 'utf8');
const sponsorExpansionMigration = await readFile(new URL('supabase/migrations/20261224050000_sponsor_portal_expansion.sql', root), 'utf8');
const earlyAccessMigration = await readFile(new URL('supabase/migrations/20261225010000_early_access_waitlist.sql', root), 'utf8');
const apkStyles = await readFile(new URL('src/styles/sponsor.css',root),'utf8');
assert.doesNotMatch(apkStyles, /sponsor-(?:workspace|form|profile|request)/);
assert.ok(apkStyles.includes('.sponsor-filter-pair') && !/#[0-9a-fA-F]{3,8}\b/.test(apkStyles));
const sponsorStyles = await readFile(new URL('web/sponsor/src/styles/sponsor.css', root), 'utf8');
const backendDocs = await readFile(new URL('docs/BACKEND-DEPLOYMENT.md', root), 'utf8');
const settingsBrowser = await readFile(new URL('tests/browser-settings.mjs', root), 'utf8');
const profileEditor = await readFile(new URL('src/components/ProfileEditor.tsx', root), 'utf8');
const expandableBio = await readFile(new URL('src/components/ExpandableBio.tsx', root), 'utf8');
const profilePhoto = await readFile(new URL('src/lib/profilePhoto.ts', root), 'utf8');
const androidSettingsGradle = await readFile(new URL('android/capacitor.settings.gradle', root), 'utf8');
const androidBuildGradle = await readFile(new URL('android/app/capacitor.build.gradle', root), 'utf8');
const locationPermission = await readFile(new URL('src/lib/locationPermission.ts', root), 'utf8');
const notificationInbox = await readFile(new URL('src/components/NotificationInbox.tsx', root), 'utf8');
const interactionSettings = await readFile(new URL('src/components/InteractionSettings.tsx', root), 'utf8');
const accountSections = await readFile(new URL('src/components/AccountSections.tsx', root), 'utf8');
const accountRouting = await readFile(new URL('src/lib/accountRouting.ts', root), 'utf8');
const kycEntryScreen = await readFile(new URL('src/components/KycEntryScreen.tsx', root), 'utf8');
const kycPanel = await readFile(new URL('src/components/KycPanel.tsx', root), 'utf8');
const productActionsBrowser = await readFile(new URL('tests/browser-product-actions.mjs', root), 'utf8');
const messagingBrowser = await readFile(new URL('tests/browser-messaging.mjs', root), 'utf8');
const uiPolishBrowser = await readFile(new URL('tests/browser-ui-polish.mjs', root), 'utf8');
const screenshotSettings = await readFile(new URL('src/components/ScreenshotSettings.tsx', root), 'utf8');
const profileApi = await readFile(new URL('src/services/profileApi.ts', root), 'utf8');
const privacyRequestsPanel = await readFile(new URL('src/components/PrivacyRequestsPanel.tsx', root), 'utf8');
const newsReporterPanel = await readFile(new URL('web/admin/src/components/NewsReporterReviewPanel.tsx', root), 'utf8');
const newsReporterBrowser = await readFile(new URL('tests/browser-news-reporter.mjs', root), 'utf8');
const billingScreen = await readFile(new URL('src/components/BillingScreen.tsx', root), 'utf8');
const billingStyles = await readFile(new URL('src/styles/billing.css', root), 'utf8');
const playBilling = await readFile(new URL('src/lib/playBilling.ts', root), 'utf8');
const billingBrowser = await readFile(new URL('tests/browser-billing.mjs', root), 'utf8');
const earlyAccessApi = await readFile(new URL('src/services/earlyAccessApi.ts', root), 'utf8');
const earlyAccessPanel = await readFile(new URL('src/components/EarlyAccessPanel.tsx', root), 'utf8');
const earlySupporterBadge = await readFile(new URL('src/components/EarlySupporterBadge.tsx', root), 'utf8');
const earlyAccessAdminApi = await readFile(new URL('web/admin/src/services/earlyAccessAdminApi.ts', root), 'utf8');
const earlyAccessAdminPanel = await readFile(new URL('web/admin/src/components/EarlyAccessAdminPanel.tsx', root), 'utf8');
const earlyAccessStyles = await readFile(new URL('src/styles/early-access.css', root), 'utf8');
assert.doesNotMatch(earlyAccessStyles, /early-admin/);
const earlyAccessTest = await readFile(new URL('scripts/test-early-access.mjs', root), 'utf8');
const earlyAccessBrowser = await readFile(new URL('tests/browser-early-access.mjs', root), 'utf8');
const adminConsole = await readFile(new URL('web/admin/src/components/AdminConsole.tsx', root), 'utf8');
const authAccess = await readFile(new URL('src/components/AuthAccess.tsx', root), 'utf8');
const signUpScreen = await readFile(new URL('src/components/SignUpScreen.tsx', root), 'utf8');
const brandSource = await readFile(new URL('src/lib/brand.ts', root), 'utf8');

assert.ok(app.includes('readInitialScreen') && app.includes('restorableScreens'), 'Safe deep links must restore on refresh while transient drafts remain non-restorable.');
assert.ok(!app.includes("if (_event === 'SIGNED_IN')"), 'Successful sign-in must not unexpectedly redirect users away from Account.');
for (const obsolete of obsoleteMigrationFiles) assert.ok(!migrationFiles.includes(obsolete), `Obsolete migration must be removed to prevent duplicate SQL: ${obsolete}`);
for (const testFile of [
  'browser-auth.mjs', 'browser-settings.mjs', 'browser-kyc.mjs', 'browser-messaging.mjs', 'browser-social-photos.mjs', 'browser-social-business.mjs', 'browser-social-interactions.mjs',
  'browser-session-lock.mjs', 'browser-screen-guides.mjs', 'browser-product-actions.mjs',
  'browser-reliability.mjs', 'browser-submissions.mjs', 'browser-sponsor.mjs', 'browser-ui-polish.mjs', 'browser-news-reporter.mjs', 'browser-billing.mjs', 'browser-early-access.mjs', 'browser-bottom-nav.mjs', 'browser-offline-sync.mjs', 'browser-user-search.mjs',
]) {
  const testSource = await readFile(new URL(`tests/${testFile}`, root), 'utf8');
  assert.ok(testSource.includes('https://localhost/#account'), `${testFile} must explicitly open the Account route before testing account/authentication UI.`);
}

for (const route of ["'home'", "'create'", "'review'", "setPublished(true)", "'explore'", "'proposal'", "'contact'", "'provider'", "'trust'", "'privacy'", "'account'", "'services'", "'communities'", "'news'", "'earn'", "'crypto'", "'sponsor'"]) {
  assert.ok(app.includes(route), `Missing screen route ${route}`);
}
for (const guardrail of [
  'SERVICE UNAVAILABLE',
  'I confirm I am 18 or older.',
  "Couldn't publish your need. Try again.",
  'Your need is under review.',
  'Publish need',
  'not a purchase, order or binding commitment',
  'No live summaries to search',
  'Recipient',
  'Proposal unavailable',
]) assert.ok(app.includes(guardrail), `Missing prototype guardrail/content: ${guardrail}`);

assert.ok(packageJson.dependencies['@supabase/supabase-js'], 'Supabase JS client dependency must exist.');
assert.ok(studentDirectoryMigration.includes('create table public.institutions') && studentDirectoryMigration.includes('None')===false, 'The institution directory migration must be database-backed and must not seed unreviewed schools.');
assert.ok(studentVerificationMigration.includes('guardian_consent_at') && studentVerificationMigration.includes('guardian_consent_required') && studentVerificationMigration.includes('student_verification_status'), 'Under-18 student verification must require guardian consent and preserve academic status separately.');
assert.ok(studentVerificationPanel.includes('Student academic verification') && studentVerificationPanel.includes('guardianConsent') && studentVerificationReview.includes('Student academic review queue'), 'The student account UI and staff review queue must be connected.');
assert.ok(studentVerificationService.includes('reserve_student_verification_document') && studentVerificationService.includes('verification-private'), 'Student evidence uploads must use the private verification storage flow.');
assert.ok(productFunction.includes('get_student_verification_queue') && productFunction.includes('review_student_verification') && productFunction.includes('ageStatus') && productFunction.includes('sellingAllowed'), 'The product API must expose separate student, age and selling eligibility statuses.');
assert.ok(client.includes('VITE_SUPABASE_PUBLISHABLE_KEY') && client.includes('VITE_SUPABASE_ANON_KEY'), 'Frontend should support publishable/legacy anon keys.');
assert.ok(client.includes('YOUR_PROJECT_REF|REPLACE_ME|CHANGE_ME') && client.includes("!value.startsWith('sb_secret_')"), 'Example placeholders and obvious secret keys must not mark the frontend as configured.');
assert.ok(!/VITE_SUPABASE_(?:SECRET|SERVICE_ROLE)/.test(client), 'Secret keys must never be read by the frontend client.');
assert.ok(service.includes("functions.invoke('submit-need'"), 'Need submission must use the Edge Function.');
assert.ok(service.includes('idempotencyKey = crypto.randomUUID()') && app.includes('requestRef.current.key'), 'Retry of the same draft must reuse its idempotency key.');
assert.ok(reportService.includes("functions.invoke('submit-report'"), 'Report API must route through its Edge Function, not direct table inserts.');
assert.ok(publicFeed.includes("readAppFeed<PublicNeedSummary>('need_summary_feed'") && publicFeed.includes("readAppFeed<PublicProposal>('public_proposal_feed'") && !publicFeed.includes(".from('needs')"), 'Frontend discovery must only query the allowlisted privacy-gated summary/proposal views.');
assert.ok(proposalService.includes("functions.invoke('set-proposal-interest'") && app.includes('LIVE PUBLISHED TERMS') && app.includes('Save interest'), 'Live proposal terms and non-binding interest must be connected through the Edge Function.');
assert.ok(app.includes("targetType: 'proposal'") && app.includes('Report proposal'), 'Live proposals must offer an actual-target report action.');
assert.ok(app.includes('If group membership changes') && app.includes('summary is removed until it is checked again'), 'Discovery UI must explain why published summaries can disappear after membership changes.');
assert.ok(contactService.includes("functions.invoke('get-contact-consent-status'") && contactService.includes("functions.invoke('set-contact-consent'") && app.includes('I explicitly authorise'), 'Proposal-specific consent must be server-backed, explicit and status-checked.');
assert.ok(providerService.includes("functions.invoke('get-provider-proposals'") && providerService.includes("functions.invoke('get-consented-contact'") && app.includes('Request audited contact access'), 'Provider contact access must use server-side ownership, consent, privacy and audit checks.');
assert.ok(app.includes('cleared after one minute') && app.includes('Hide contact details'), 'Revealed contact details need a temporary UI view and an immediate hide control.');
assert.ok(privacyService.includes("functions.invoke('submit-privacy-request'") && privacyRequestsPanel.includes('Submit privacy request') && privacyRequestsPanel.includes('does not automatically export data'), 'Privacy rights requests must be idempotent, tracked and honest about non-automatic fulfillment.');
assert.ok(privacyRequestFunction.includes('authenticateRequest(req)') && privacyRequestFunction.includes("admin.rpc('submit_privacy_request'") && privacyRequestFunction.includes("req.headers.get('x-idempotency-key')"), 'Privacy request intake must validate the caller JWT and use the idempotent service-only RPC.');
assert.ok(providerListFunction.includes('authenticateRequest(req)') && providerListFunction.includes("admin.rpc('get_provider_proposals'"), 'Provider proposals must be selected through authenticated server-side ownership filtering.');
assert.ok(packageJson.dependencies['@capacitor/core']?.startsWith('8.'), 'Capacitor 8 runtime should be configured.');
assert.ok(packageJson.devDependencies['@capacitor/cli']?.startsWith('8.') && packageJson.dependencies['@capacitor/android']?.startsWith('8.'), 'Capacitor CLI and Android platform should be configured.');
assert.ok(capacitorConfig.includes("appId: 'ng.projectgoke.app'") && capacitorConfig.includes("appName: 'Project Goke'") && capacitorConfig.includes("webDir: 'dist'"), 'Native Android app ID, name and build output must be configured.');
assert.ok(androidAppGradle.includes('namespace = "ng.projectgoke.app"') && androidAppGradle.includes('applicationId "ng.projectgoke.app"') && !androidAppGradle.includes('ng.projectsignal.app'), 'Android namespace and applicationId must use ng.projectgoke.app.');
assert.ok(androidStrings.includes('<string name="app_name">Project Goke</string>') && androidStrings.includes('<string name="title_activity_main">Project Goke</string>') && androidStrings.includes('<string name="package_name">ng.projectgoke.app</string>') && androidStrings.includes('<string name="custom_url_scheme">ng.projectgoke.app</string>') && !androidStrings.includes('ng.projectsignal.app'), 'Android strings must use Project Goke, ng.projectgoke.app and the updated deep-link scheme.');
assert.deepEqual(androidJavaFiles, ['MainActivity.java', 'NotificationSettingsPlugin.java', 'ScreenshotPlugin.java', 'SignalFeedbackPlugin.java', 'SignalUnlockPlugin.java'], 'Android Java sources must live under the ng.projectgoke.app package.');
assert.ok(!legacyJavaPathExists && androidJavaSources.every((source) => source.startsWith('package ng.projectgoke.app;')), 'Every Android Java source must declare package ng.projectgoke.app and the legacy package directory must be removed.');
assert.ok(packageJson.name === 'project-goke-app' && packageLock.name === 'project-goke-app' && packageLock.packages[''].name === 'project-goke-app' && landingPackageJson.name === 'project-goke-landing' && sponsorPackageJson.name === 'project-goke-sponsor' && adminPackageJson.name === 'project-goke-admin', 'Root and portal package names must use the Project Goke package names.');
assert.ok(websiteReleaseTest.includes('https://play.google.com/store/apps/details?id=ng.projectgoke.app') && !websiteReleaseTest.includes('details?id=ng.projectsignal.app'), 'Website release tests must use the updated Play Store package.');
assert.ok(!main.includes('serviceWorker.register') && !indexHtml.includes('rel="manifest"'), 'The app must not register a PWA service worker or link a web app manifest.');
assert.equal(releaseMeta.status, 'development', 'Public release status must stay in development until verified.');
assert.equal(releaseMeta.apkUrl, null, 'No APK link should exist before a signed release.');
assert.equal(releaseMeta.playStoreUrl, null, 'No Play Store link should exist before the listing is published.');
assert.ok(websiteJs.includes('validHash') && websiteJs.includes('validSize') && websiteJs.includes("status === 'released'"), 'Website must gate direct APK links on a release status, checksum and file size.');
const lowerWebsiteHtml = websiteHtml.toLowerCase();
assert.ok(lowerWebsiteHtml.includes('services') && lowerWebsiteHtml.includes('communities') && lowerWebsiteHtml.includes('news') && lowerWebsiteHtml.includes('crypto earn'), 'Public website must describe the agreed product areas.');
const brandMotto = 'Awaken. Arise. Impact.';
const brandAim = 'To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.';
const brandMeaning = 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.';
for (const [name, source] of [['website index', websiteHtml], ['website privacy', websitePrivacy], ['website release notes', websiteReleaseNotes], ['sponsor page', sponsorHtml], ['sponsor main', sponsorMain], ['sponsor portal screen', sponsorScreen], ['admin page', adminHtml], ['admin main', adminMain], ['admin security', adminSecurity]]) {
  assert.ok(source.includes('Project Goke') && !source.includes('Project Signal'), `${name} must use the Project Goke brand everywhere it is visible.`);
}
assert.ok(websitePrivacy.includes(brandMeaning), 'The legacy website privacy page must include the exact Project Goke name meaning.');
assert.ok(sponsorMain.includes('Project Goke email and password') && sponsorScreen.includes('Project Goke app') && adminMain.includes('Project Goke reviews') && adminSecurity.includes('Project Goke ${new Date().toISOString().slice(0, 10)}'), 'Sponsor and admin portals must keep their visible Project Goke copy.');
assert.ok(svgFiles.length >= 13, 'Expected thirteen prepared Figma-import SVG screens.');
assert.ok(app.includes('Find a service that fits.') && app.includes('A place to learn from others.') && app.includes('Know what has been checked.') && app.includes('Take part in paid research.') && app.includes('Crypto Earn is coming soon.'), 'Each new product area must use plain-language screen copy.');
assert.ok(app.includes('Project Goke will not hold your crypto') && app.includes('There is no guaranteed APY') && app.includes('Crypto value can go down. Yield is variable and provided by third-party protocols. You control your keys.') && app.includes('Rewards are not guaranteed income') && app.includes('Your listing was sent for review') === false, 'Product copy must keep crypto custody out of scope, disclose variable third-party yield and avoid promising earnings.');
assert.ok(productService.includes("functions.invoke('product-api'") && productFunction.includes('authenticateRequest(req)'), 'Product mutations must use the authenticated product Edge Function.');
assert.ok(productFunction.includes('APP_ALLOWED_ORIGINS') && productFunction.includes('This origin is not allowed.') && !productFunction.includes("'Access-Control-Allow-Origin': '*'"), 'The new product API must use an origin allowlist rather than wildcard CORS.');
for (const marker of ['service_listing_feed','community_directory','news_feed','funded_campaign_feed','crypto_campaign_feed','apply_to_campaign','review_campaign_evidence','review_news_submission','request_reward_payout','verified_payout_destination_required','adult_verification_required','public.service_user_has_role','create_service_inquiry','send_service_message','update_service_inquiry_status','submit_service_review','review_service_review','review_campaign_application','submit_campaign_appeal','review_campaign_appeal']) assert.ok(productMigration.includes(marker), `Missing product domain security marker: ${marker}`);
assert.ok(productTests.includes('browser cannot insert a service listing directly') && productTests.includes('all product domain tables have RLS enabled') && productTests.includes('authenticated users cannot call the privileged campaign workflow RPC directly') && productTests.includes('users cannot self-verify payout destinations'), 'Product domain tests must cover direct writes, RLS and privileged RPC access.');
assert.ok(productService.includes('fetchMyServiceInquiries') && app.includes('Adult verification is required to apply') && app.includes('Service messages') && app.includes('Send review for moderation') && app.includes('Submit appeal') && app.includes('Report story'), 'Services messaging, eligible reviews, and product-domain reporting must be connected in the UI.');
assert.ok(communityMigration.includes("'signal-service-community'") && communityMigration.includes("'technology-phone-repairs'") && communityMigration.includes("'occupation_verified'"), 'Community migration must seed the shared group and trade groups.');
for (const marker of ['request_community_occupation_access','review_community_occupation_request','approved_trade_group_access_required','revoke_trade_community_access_after_kyc_change','community_occupation_requests_one_open_idx']) assert.ok(communityMigration.includes(marker), `Missing trade-group access control: ${marker}`);
assert.ok(communityMigration.includes('create policy verified_device_required') && deployScript.includes('20261104040507') && deployScript.includes('professional_groups'), 'Professional groups must retain device-session security and be included in the backend deployment checks.');
const ownerMigration = await readFile(new URL('supabase/migrations/20261104052014_owner_workflows_v0_6_19.sql', root), 'utf8');
const auditMigration = await readFile(new URL('supabase/migrations/20261104064037_admin_only_audit_log.sql', root), 'utf8');
assert.ok(ownerMigration.includes('manage_owned_service_listing') && ownerMigration.includes('resubmit_news_submission') && auditMigration.includes("service_user_has_role(p_actor_user_id, 'admin')"), 'Owner workflows and administrator-only audit migration must be packaged.');
assert.ok(productFunction.includes("manage_owned_service_listing") && productFunction.includes("resubmit_news_submission"), 'Product API must expose the owner workflow actions.');
assert.ok(app.includes('request_community_occupation_access') && desk.includes('communityOccupationRequests') && app.includes('Work verification required') && app.includes('Group rules'), 'Community UI must support occupation requests, plain-language rules and moderator decisions.');
assert.ok(databaseScript.includes('trade group cannot be joined without moderator approval') && databaseScript.includes('pending request is not enough to join a trade group') && databaseScript.includes('approval adds the member to the trade group'), 'Database tests must cover trade-group access controls.');

for (const marker of [
  'alter table public.%I enable row level security',
  'revoke all on all tables in schema public from anon, authenticated',
  'create table public.idempotency_records',
  'pg_advisory_xact_lock',
  "public.service_user_has_role(p_actor_user_id, 'moderator')",
  'create view public.need_summary_feed',
  'create view public.public_proposal_feed',
  'distinct ds.user_id',
  'context_reidentification_passed = false',
  'set published_at = null, privacy_review_passed = false',
  'privacy_review_passed = true',
  'public.authorize_contact_access',
  'public.get_contact_consent_status',
  'public.get_provider_proposals',
  'public.submit_privacy_request',
  'active_consents_revoked',
  'privacy_request_rate_limited',
  'privacy_request_created',
  'email_contact_not_configured',
  'contact_email_unavailable',
  'v_appeal_until',
  "'consented_contact_accessed'",
  "'audit_log_viewed'",
  "'need_appeal_submitted'",
  'revoke all on function public.submit_need',
  'grant execute on function public.submit_need',
]) assert.ok(migration.includes(marker), `Missing backend security marker: ${marker}`);

assert.ok(!/select u\.email into v_email from auth\.users/i.test(migration), 'Consent access must never silently fall back to the account-login email.');
assert.ok(!/jsonb_build_object\(\s*'requester_id',\s*v_consent\.requester_id/i.test(migration), 'Provider contact responses must not expose an internal requester UUID.');
assert.ok(migration.includes('least recently accessed consent first'), 'Repeated provider contact access should rotate among eligible consents rather than always selecting the newest.');
assert.ok(migration.includes('Audit approved-provider workspace reads even when the eligible proposal list is empty') && testSql.includes('empty provider proposal list access is still audited'), 'Provider list access must be logged even when privacy filtering leaves no eligible offers.');
assert.ok(!/grant\s+select\s+on\s+public\.(?:audit_events|moderation_cases|moderation_actions)\s+to\s+authenticated/i.test(migration), 'Privileged audit/case tables must not be directly readable by browser roles.');
assert.ok(!/grant\s+insert\s+on\s+public\.needs\s+to\s+authenticated/i.test(migration), 'Needs must be inserted through the server-side submission path.');
assert.ok(!/grant\s+update\s*\([^)]*\)\s+on\s+public\.needs\s+to\s+authenticated/i.test(migration), 'Need edits must be server-side and audited.');
assert.ok(envExample.includes('NEVER place the following in this file'), 'Environment example must warn against secret leakage.');
assert.ok(backendReadme.includes('must not be replayed') && backendReadme.includes('thirty-six migration files') && backendReadme.includes('thirty-four packaged migrations recorded') && backendReadme.includes('user_search') && backendReadme.includes('20261230010000_user_search.sql') && backendReadme.includes('project_goke_brand') && backendReadme.includes('20261231010000_project_goke_brand.sql') && backendReadme.includes('pending') && backendReadme.includes('all twenty-five configured Edge Functions redeployed') && backendReadme.includes('51913990737') && backendReadme.includes('early-access-waitlist') && backendReadme.includes('sponsor_benefactor_types') && backendReadme.includes('profile_avatar_storage') && backendReadme.includes('51998721397') && backendReadme.includes('52152964219') && backendReadme.includes('52434701289') && backendReadme.includes('sponsor-portal-expansion') && backendReadme.includes('social-interactions-and-feed-ads') && backendReadme.includes('official_welcome_post') && backendReadme.includes('20261227010000_official_welcome_post.sql') && backendReadme.includes('crypto_interest_requests') && backendReadme.includes('20261228010000_crypto_interest_requests.sql') && backendReadme.includes('applied it and verified the table, RPCs and service-role-only grants') && backendReadme.includes('20261104040507_professional_communities.sql') && backendReadme.includes('20261104040517_community_category_revoke.sql') && backendReadme.includes('20261231010000_project_goke_brand.sql'), 'Backend setup must identify the connected deployment, verified production state, current migration record, the applied official welcome post and crypto interest migrations and prevent migration replay.');
assert.ok(backendDocs.includes('thirty-six migration files') && backendDocs.includes('all thirty-one packaged migrations') && backendDocs.includes('thirty-four packaged migrations recorded') && backendDocs.includes('project_goke_brand') && backendDocs.includes('20261231010000_project_goke_brand.sql') && backendDocs.includes('early-access-waitlist') && backendDocs.includes('sponsor_benefactor_types') && backendDocs.includes('profile_avatar_storage') && backendDocs.includes('official welcome post') && backendDocs.includes('51998721397') && backendDocs.includes('51913990737') && backendDocs.includes('52152964219') && backendDocs.includes('52434701289') && backendDocs.includes('was applied by Backend update run `52434701289` on 29 December 2026') && backendDocs.includes('crypto_interest_requests') && backendDocs.includes('20261228010000_crypto_interest_requests.sql') && backendDocs.includes('user_search') && backendDocs.includes('20261230010000_user_search.sql') && backendDocs.includes('pending') && backendDocs.includes('KYC document correction') && backendDocs.includes('notification category channels') && backendDocs.includes('social interactions and feed ads') && backendDocs.includes('profile expansion') && backendDocs.includes('sponsor portal expansion') && backendDocs.includes('25 active Edge Functions configured in `supabase/config.toml`') && backendDocs.includes('deployed all twenty-five'), 'Backend deployment docs must match the packaged migrations, deployed functions, applied migration records including the official welcome post and crypto interest requests and verified production state.');
const kycCorrectionIndex = deployScript.indexOf("'20261222170000'");
const notificationCategoryIndex = deployScript.indexOf("'20261222190000'");
const sponsorPortalIndex = deployScript.indexOf("'20261223010000'");
const profileExpansionIndex = deployScript.indexOf("'20261224030000'");
const socialInteractionsIndex = deployScript.indexOf("'20261224040000'");
const sponsorExpansionIndex = deployScript.indexOf("'20261224050000'");
const earlyAccessIndex = deployScript.indexOf("'20261225010000'");
assert.ok(kycCorrectionIndex > 0 && kycCorrectionIndex < notificationCategoryIndex && notificationCategoryIndex < sponsorPortalIndex && sponsorPortalIndex < profileExpansionIndex && profileExpansionIndex < socialInteractionsIndex && socialInteractionsIndex < sponsorExpansionIndex && sponsorExpansionIndex < earlyAccessIndex && earlyAccessIndex < deployScript.indexOf("'20261226010000'") && deployScript.indexOf("'20261226010000'") < deployScript.indexOf("'20261226020000'") && deployScript.indexOf("'20261226020000'") < deployScript.indexOf("'20261227010000'") && deployScript.indexOf("'20261227010000'") < deployScript.indexOf("'20261228010000'") && deployScript.indexOf("'20261228010000'") < deployScript.indexOf("'20261230010000'") && deployScript.indexOf("'20261230010000'") < deployScript.indexOf("'20261231010000'"), 'Backend deployment guards must apply pending migrations in filename version order, with profile expansion before social interactions, sponsor expansion and early access before benefactor types, profile avatar storage, the official welcome post and crypto interest requests last.');
const qaSeedSql = await readFile(new URL('supabase/seed/qa_seed.sql', root), 'utf8');
const qaSeedScript = await readFile(new URL('scripts/qa-seed.mjs', root), 'utf8');
const qaSeedTest = await readFile(new URL('scripts/test-qa-seed.mjs', root), 'utf8');
const qaSeedDocs = await readFile(new URL('docs/QA-SEED.md', root), 'utf8');
assert.ok(qaSeedSql.includes('__QA_USER_ID__') && qaSeedSql.includes('7a000000-0000-4000-8000-') && qaSeedSql.includes('qa_seed_applied') && qaSeedSql.includes('projectsignal.invalid') && !qaSeedSql.includes('insert into public.payout_requests') && (qaSeedSql.match(/on conflict/g) || []).length >= 20, 'The QA seed must stay idempotent with fixed sample UUIDs, reserved identities, an audited application event and never fake withdrawal requests.');
assert.ok(!qaSeedSql.includes('QA sample story.') && !qaSeedSql.includes('QA sample discussion:') && !qaSeedSql.includes('QA sample listing.') && !/Member\s+7a/i.test(qaSeedSql) && qaSeedSql.includes('Ngozi Eze') && qaSeedSql.includes('Tunde Bakare') && qaSeedSql.includes('Amaka Obi'), 'The QA seed must use realistic member names and avoid developer-prefixed story, discussion or service listing copy.');
assert.ok(qaSeedScript.includes("has('--apply')") && qaSeedScript.includes('--email') && qaSeedScript.includes('__QA_USER_ID__') && qaSeedScript.includes('__QA_MEDIA_SOCIAL__') && qaSeedScript.includes('app-photos') && qaSeedScript.includes('SUPABASE_SERVICE_ROLE_KEY'), 'The QA seed script must require --apply, attach user-scoped content to the --email account and only upload placeholder photos with an explicit service key.');
assert.ok(qaSeedTest.includes('Applied 36 migrations before QA seed.') && qaSeedTest.includes('repeated QA seed runs never duplicate rows or queue duplicate pushes') && qaSeedTest.includes('the seed never creates withdrawal requests') && qaSeedTest.includes('published articles never expose QA sample copy') && qaSeedTest.includes('group posts never expose QA sample copy') && qaSeedTest.includes('service listings never expose QA sample copy') && qaSeedTest.includes('sample profiles use real names instead of raw member IDs') && qaSeedTest.includes('QA seed checks passed'), 'The QA seed regression test must prove idempotency, per-screen content, realistic QA copy, clean service copy and the no-fake-withdrawal rule.');
assert.ok(denoTasks.includes('"test:qa-seed"') && denoTasks.includes('deno task test:sponsor && deno task test:qa-seed'), 'The QA seed regression task must run locally and inside the CI test chain.');
assert.ok(qaSeedDocs.includes('scripts/qa-seed.mjs') && qaSeedDocs.includes('--apply') && qaSeedDocs.includes('Idempotent') && qaSeedDocs.includes('7a000000-0000-4000-8000-') && qaSeedDocs.includes('Removing the seed') && qaSeedDocs.includes('Known gaps'), 'QA seed docs must explain how to apply, remove and bound the idempotent seed.');
assert.ok(backendReadme.includes('docs/QA-SEED.md'), 'The backend README must point at the QA seed documentation.');
assert.ok(deployScript.includes("name==='kyc_document_correction'") && deployScript.includes("name==='notification_category_channels'") && deployScript.includes('kyc_get_submission') && deployScript.includes('kyc_submit_correction') && deployScript.includes('kyc_cleanup_candidates') && deployScript.includes('app_notifications_kind_check') && deployScript.includes('claim_push_batch'), 'Backend deployment guards must cover the KYC document correction and notification category channel migrations.');
assert.ok(deploymentGuardTest.includes('kycCorrectionPartial') && deploymentGuardTest.includes('notificationPartial') && deploymentGuardTest.includes('officialWelcomePartial') && deploymentGuardTest.includes('badKycGrants') && deploymentGuardTest.includes('badNotificationGrants') && deploymentGuardTest.includes('userSearchPartial') && deploymentGuardTest.includes('projectGokePartial') && deploymentGuardTest.includes('Project Goke brand migration is pending') && deploymentGuardTest.includes('Pending migrations must be applied in filename version order'), 'Backend deployment tests must cover KYC correction, notification category, official welcome and user search guards and migration ordering.');
assert.ok(deployPgliteTest.includes("expectedPending") && deployPgliteTest.includes('kyc_document_correction') && deployPgliteTest.includes('notification_category_channels') && deployPgliteTest.includes('sponsor_portal_expansion') && deployPgliteTest.includes('early_access_waitlist') && deployPgliteTest.includes('profile_avatar_storage') && deployPgliteTest.includes('official_welcome_post') && deployPgliteTest.includes('crypto_interest_requests') && deployPgliteTest.includes('user_search') && deployPgliteTest.includes('project_goke_brand') && deployPgliteTest.includes('assert.equal(writes, 15') && denoTasks.includes('test:deploy-pglite'), 'The full deploy-path PGlite test must apply all fifteen pending migrations in order and run in the test suite.');
assert.ok(kycCorrectionMigration.includes('kyc_submissions') && kycCorrectionMigration.includes('kyc_get_submission') && kycCorrectionMigration.includes('kyc_request_resubmission') && kycCorrectionMigration.includes('kyc_submit_correction') && kycCorrectionMigration.includes("'kyc-documents'") && kycCorrectionMigration.includes('revoke all on function public.kyc_get_submission() from public,anon'), 'KYC document correction migration must package private submissions, correction RPCs and the private upload bucket policy.');
assert.ok(notificationCategoryMigration.includes("'activity','reminder'") && notificationCategoryMigration.includes("'kind',n.kind") && notificationCategoryMigration.includes('claim_push_batch') && notificationCategoryMigration.includes('grant execute on function public.claim_push_batch() to service_role'), 'Notification category migration must add activity/reminder kinds and return kind to the service-role push worker.');
assert.ok(backendWorkflow.includes('deno task test') && backendWorkflow.includes('scripts/deploy-backend.mjs --apply') && backendWorkflow.includes('functions="$(sed -n') && backendWorkflow.includes('supabase functions deploy "$fn"') && !/supabase functions deploy public-feed --project-ref/.test(backendWorkflow), 'Backend workflow must run tests, guarded migrations and deploy every configured Edge Function rather than a stale subset.');
assert.ok(/select\s+plan\(\d+\)/i.test(testSql), 'Database RLS tests should declare their expected assertion count.');
const declaredPlan = Number(testSql.match(/select\s+plan\((\d+)\)/i)?.[1]);
const assertionCount = [...testSql.matchAll(/^select\s+(?:is|ok|pass|fail|throws_ok|lives_ok|results_eq|isnt|like|unlike)\s*\(/gim)].length;
assert.equal(declaredPlan, assertionCount, 'pgTAP plan count must match the number of test assertions.');
assert.ok(migration.includes('count(distinct ds.user_id)') && testSql.includes('summary is immediately suppressed after unique count falls below five') && testSql.includes('invalidates the previous contextual privacy review') && testSql.includes('unpublishes the old summary pending a fresh review'), 'Public feed and database tests must guard live unique-person counts and require re-review after membership changes.');
assert.ok(hardeningMigration.includes('revoke all on tables from anon, authenticated') && hardeningMigration.includes('revoke execute on functions from public'), 'Default privileges must not expose future public-schema objects to browser roles.');
assert.ok(hardeningTests.includes('every current public base table has row level security enabled') && /select\s+plan\(5\)/i.test(hardeningTests), 'Dedicated RLS hardening tests must cover all public base tables and sensitive grants.');
assert.ok(/revoke\s+insert\s+on\s+public\.privacy_requests\s+from\s+anon,\s*authenticated/i.test(migration) && testSql.includes('browser cannot bypass the privacy request Edge Function') && testSql.includes('requester cannot view another account privacy requests'), 'Privacy request history must be requester-only and direct browser writes must be denied.');
assert.ok(testSql.includes('provider cannot use a login email as fallback') && testSql.includes('contact update records consent revocation history') && testSql.includes('successful contact access is audited') && testSql.includes('approval response has no appeal deadline') && testSql.includes('approval review record has no appeal deadline') && testSql.includes('provider proposal list removes offers as soon as the linked demand summary becomes unsafe') && testSql.includes('provider proposal listing is server-only') && testSql.includes('provider contact retrieval rotates to a separately consenting requester not yet accessed') && testSql.includes('retry with the same privacy request key does not create a duplicate') && testSql.includes('browser cannot bypass the privacy request Edge Function'), 'RLS test suite must cover contact email consent/revocation/access audits, live provider-list gating and appeal deadline correctness.');

// Ensure every configured Edge Function has source code on disk.
const config = await readFile(new URL('supabase/config.toml', root), 'utf8');
const configuredFunctions = [...config.matchAll(/^\[functions\.([^\]]+)\]/gm)].map((m) => m[1]);
const functionBlocks = config.split(/\n(?=\[)/).filter((block) => /^\[functions\./.test(block.trimStart()));
assert.equal(functionBlocks.length, configuredFunctions.length, 'Each configured Edge Function must have a separate config block.');
for (const block of functionBlocks) { const publicFeedBlock = /^\[functions\.(public-feed|kyc-api|messaging-api|device-access|need-categories)\]/.test(block.trimStart()); assert.ok(publicFeedBlock ? /verify_jwt\s*=\s*false/.test(block) : /verify_jwt\s*=\s*true/.test(block), 'Authenticated functions require gateway JWT validation; the public feed checks its app key and optional session in-handler.'); }
for (const fn of configuredFunctions) {
  assert.ok(await stat(new URL(`supabase/functions/${fn}/index.ts`, root)).then(() => true).catch(() => false), `Configured Edge Function missing source: ${fn}`);
}
for (const dirent of edgeFunctions.filter((entry) => entry.isDirectory() && entry.name !== '_shared')) {
  assert.ok(await stat(new URL(`supabase/functions/${dirent.name}/index.ts`, root)).then(() => true).catch(() => false), `Function directory missing index.ts: ${dirent.name}`);
}

const communityWorkspace = await readFile(new URL('src/components/ProductWorkspace.tsx', root), 'utf8');
assert.ok(communityWorkspace.includes('communitySearch') && communityWorkspace.includes('communityCategory') && communityWorkspace.includes('filteredCommunities'), 'Community discovery must support live text search and category filtering.');
assert.ok(communityWorkspace.includes('Search groups') && communityWorkspace.includes('Filter groups by category') && communityWorkspace.includes('No groups match your search') && communityWorkspace.includes('Clear filters'), 'Community discovery filters must be accessible, show result counts and provide an empty-state reset.');
assert.ok(communityWorkspace.includes('communityFeedSort') && communityWorkspace.includes('Sort group discussions') && communityWorkspace.includes('Newest first') && communityWorkspace.includes('Oldest first'), 'Community discussions must support accessible newest/oldest sorting.');
assert.ok(communityWorkspace.includes('refreshCommunityFeed') && communityWorkspace.includes('Refresh feed') && communityWorkspace.includes('Group discussions are up to date.'), 'Community discussions must provide a working refresh action with feedback.');
assert.ok(communityWorkspace.includes('communityPostSearch') && communityWorkspace.includes('Search discussions') && communityWorkspace.includes('No discussions match your search') && communityWorkspace.includes('Clear search'), 'Group discussions must support accessible post and author search with an empty-state reset.');
assert.ok(communityWorkspace.includes('communityPostDraft') && communityWorkspace.includes('2,400 characters') && communityWorkspace.includes('aria-live="polite"') && communityWorkspace.includes('!communityPostDraft.trim()'), 'Group discussion composer must show an accessible character count and prevent blank submissions.');
assert.ok(communityWorkspace.includes('member_count') && communityWorkspace.includes('data-area={area}') && !communityWorkspace.includes('Complete account verification in Profile before joining a group or posting.'), 'Community directory and group headers must show active member counts, share one compact verification notice and avoid duplicate directory verification blocks.');

const socialComponent = await readFile(new URL('src/components/SocialFeedScreen.tsx', root), 'utf8');
const socialStyles = await readFile(new URL('src/styles/social.css', root), 'utf8');
const socialMigration = await readFile(new URL('supabase/migrations/20261219090000_social_experience_foundation.sql', root), 'utf8');
const socialApi = await readFile(new URL('supabase/functions/product-api/index.ts', root), 'utf8');
const socialMessaging = await readFile(new URL('supabase/functions/messaging-api/index.ts', root), 'utf8');
const socialPhotoMigration = await readFile(new URL('supabase/migrations/20261219120000_social_post_photos.sql', root), 'utf8');
const socialPhotoBrowser = await readFile(new URL('tests/browser-social-photos.mjs', root), 'utf8');
const socialBusinessBrowser = await readFile(new URL('tests/browser-social-business.mjs', root), 'utf8');
assert.ok(socialMigration.includes('social_posts') && socialMigration.includes('social_post_likes') && socialMigration.includes('social_comments') && socialMigration.includes('social_follows'), 'Social schema must include posts, likes, comments and follows.');
assert.ok(socialMigration.includes('social_following_post_feed') && socialMigration.includes('on conflict do nothing') && socialMigration.includes('app_notifications'), 'Following feed and idempotent social notifications must be implemented.');
assert.ok(reportService.includes("'social_post'") && reportFunction.includes("'social_post'") && socialComponent.includes('Report'), 'Social posts must support the existing moderation/report workflow.');
assert.ok(socialApi.includes('create_social_post') && socialApi.includes('set_social_post_like_notify') && socialApi.includes('create_social_comment') && socialApi.includes('set_user_follow'), 'Social writes must be routed through the authenticated product API.');
assert.ok(socialMessaging.includes('target_type,target_id') && socialComponent.includes('Publish post') && socialComponent.includes('Following') && socialComponent.includes('Reply') && !/>Comment</.test(socialComponent), 'Social UI and notification destinations must be connected.');
assert.ok(socialComponent.includes('Verify your account to post, like, reply or follow.') && socialComponent.includes('No posts from people you follow yet') && socialComponent.includes('Explore Discover') && !socialComponent.includes('social-footnote') && !socialComponent.includes('Business updates are separate from reviewed service listings.'), 'Social must keep its compact verification notice and Following empty state without the service-listing footnote.');
assert.ok(socialPhotoMigration.includes("purpose in ('chat','news','social')") && socialPhotoMigration.includes('media_id') && socialPhotoMigration.includes('bound_at'), 'Social photos must use the existing private media store and bind uploads to one post.');
assert.ok(socialMessaging.includes('read_social_media') && socialMessaging.includes('createSignedUrl(photo.data.object_path,120)') && socialComponent.includes('uploadToSignedUrl') && socialComponent.includes('<PrivatePhoto id={post.media_id} social/>'), 'Social photo uploads and reads must use short-lived signed URLs with post visibility checks.');
assert.ok(socialPhotoBrowser.includes('reserve_media') && socialPhotoBrowser.includes('read_social_media') && socialPhotoBrowser.includes('uploadToSignedUrl')===false, 'Social photo browser test must exercise the reservation, completion and read API flow.');
assert.ok(socialApi.includes(".eq('status', 'approved')") && socialApi.includes('.limit(3)') && socialApi.includes('businesses: businesses ?? []') && socialComponent.includes('profile.businesses') && socialBusinessBrowser.includes('Yaba Repairs'), 'Social profiles must expose only a small set of approved business listings with browser coverage.');
assert.ok(socialApi.includes("if (action === 'get_social_connections')") && socialApi.includes(".select('id,display_name,username,city,state_name,visibility,photo_object_path,avatar_url')") && socialApi.includes("canSee('city')") && socialApi.includes("canSee('state_name')") && socialApi.includes('early_supporter: earlySupporters.has(id)') && socialApi.includes('is_following: following.has(id)'), 'Social connection lists must enrich Followers and Following with visibility-safe profile fields and follow state.');
assert.ok(productService.includes('SocialConnection') && socialComponent.includes('social-connections-page') && socialComponent.includes('Back to profile') && socialComponent.includes('Search ${connectionKind}') && socialComponent.includes('social-connection-skeleton') && socialComponent.includes('set_user_follow') && socialComponent.includes('window.history.pushState') && socialComponent.includes("window.addEventListener('popstate'") && !socialComponent.includes('className="social-connections"') && socialStyles.includes('.social-connections-page') && !socialStyles.includes('.social-connections{'), 'Followers and Following must open dedicated searchable destinations with retry states, follow toggles and system Back support instead of the inline block.');
assert.ok(socialBusinessBrowser.includes('social-connection-skeleton') && socialBusinessBrowser.includes('Back to profile') && socialBusinessBrowser.includes('window.history.back()') && socialBusinessBrowser.includes("user.id&&call.kind==='followers'") && socialBusinessBrowser.includes("user.id&&call.kind==='following'") && socialBusinessBrowser.includes('Post actions keep their readable labels when counts exist'), 'Social browser coverage must exercise dedicated Followers and Following destinations, navigation and counted action readability.');

for (const marker of [
  'create table public.sponsor_profiles', 'create table public.sponsor_requests',
  'create view public.sponsor_showcase_feed with (security_barrier=true,security_invoker=true)',
  'purpose in (\'chat\',\'news\',\'social\',\'sponsor\')',
  'create policy verified_device_required on public.sponsor_profiles',
  'create policy verified_device_required on public.sponsor_requests',
  'save_sponsor_profile', 'create_sponsor_request', 'review_sponsor_request',
  'institution_unavailable', 'nigerian_state_required', 'sponsor_photo_unavailable',
  'when \'sponsor_showcase_feed\' then v_order:=\'published_at\'',
  'grant all on public.sponsor_profiles, public.sponsor_requests to service_role',
]) assert.ok(sponsorMigration.includes(marker), `Missing Sponsor Portal database security marker: ${marker}`);
assert.ok(!/note,|photo_id,|object_path/.test(sponsorMigration.slice(sponsorMigration.indexOf('create view public.sponsor_showcase_feed'), sponsorMigration.indexOf('create or replace function public.read_app_feed'))), 'The sponsor showcase view must never expose private notes or photo paths.');
for (const marker of [
  'add column benefactor_type text', 'add column title_role text', 'add column country text', 'add column state_town text',
  'add column support_type text', 'add column target_country text', 'add column currency text',
  'sponsor_profiles_benefactor_type_check', "benefactor_type in ('Company','Church','Mosque','Traditional Ruler','Individual')",
  'sponsor_profiles_title_role_check', 'sponsor_profiles_country_check', 'sponsor_profiles_state_town_check',
  'sponsor_requests_support_type_check', "support_type in ('Textbooks','Scholarship','Fees','Equipment','Community program')",
  'sponsor_requests_target_country_check', 'sponsor_requests_currency_check', "currency in ('NGN','USD','GBP','EUR')",
  'drop function if exists public.save_sponsor_profile(uuid,text);',
  'drop function if exists public.create_sponsor_request(uuid,text,text,uuid,text,text,text,bigint,text,uuid);',
  'create function public.save_sponsor_profile(', 'p_benefactor_type text', 'p_country text', 'p_state_town text', 'p_title_role text',
  'create function public.create_sponsor_request(', 'p_support_type text', 'p_target_country text', 'p_currency text',
  "when 'Books and supplies' then 'Textbooks'", "when 'Learning support' then 'Scholarship'", "when 'Technology' then 'Equipment'",
  "when 'Textbooks' then 'Books and supplies'", "when 'Scholarship' then 'Learning support'", "when 'Fees' then 'Learning support'",
  "when 'Equipment' then 'Technology'", "else 'Other'", "if v_target<>'Nigeria' then",
  'unsupported_sponsor_country', 'invalid_sponsor_currency', 'invalid_sponsor_support_type',
  "grant execute on function public.save_sponsor_profile(uuid,text,text,text,text,text) to service_role;",
  "grant execute on function public.create_sponsor_request(uuid,text,text,uuid,text,text,text,text,text,bigint,text,uuid) to service_role;",
  'grant select on public.sponsor_showcase_feed to service_role;',
  's.benefactor_type,', 'r.support_type, r.target_country, r.currency',
]) assert.ok(sponsorExpansionMigration.includes(marker), `Missing Sponsor Portal expansion migration marker: ${marker}`);
assert.ok(!/grant[^;]+to\s+(?:anon|authenticated)/i.test(sponsorExpansionMigration), 'Sponsor Portal expansion must not grant browser roles direct access.');
assert.ok(!/note,|photo_id,|object_path/.test(sponsorExpansionMigration.slice(sponsorExpansionMigration.indexOf('create or replace view public.sponsor_showcase_feed'), sponsorExpansionMigration.indexOf('grant select on public.sponsor_showcase_feed'))), 'The expanded sponsor showcase view must never expose private notes or photo paths.');
for (const marker of ['get_sponsor_workspace','save_sponsor_profile','create_sponsor_request','get_sponsor_review_queue','review_sponsor_request']) assert.ok(productFunction.includes(`'${marker}'`), `Missing Sponsor Portal product API action: ${marker}`);
assert.ok(productFunction.includes("!roles.includes('admin') || aal !== 'aal2'"), 'Sponsor review must require an administrator with two-step verification.');
for (const marker of ['sponsorBenefactorTypes', 'sponsorSupportTypes', 'sponsorCurrencies', 'p_benefactor_type: benefactorType', 'p_support_type: supportType', 'p_target_country: targetCountry', 'p_currency: currency', 'Sponsorship is available in Nigeria only right now.', 'Choose a listed support type.', 'Choose a listed currency.']) assert.ok(productFunction.includes(marker), `Missing Sponsor Portal API validation marker: ${marker}`);
for (const marker of ['SponsorBenefactorType', 'SponsorSupportType', 'SponsorCurrency', 'sponsorBenefactorTypes', 'sponsorSupportTypes', 'sponsorCurrencies', 'sponsorProfileCountries', 'benefactor_type', 'support_type', 'target_country', 'currency']) assert.ok(sponsorService.includes(marker), `Missing Sponsor Portal client contract marker: ${marker}`);
assert.ok(messagingFunction.includes("'chat','news','social','sponsor'") && messagingFunction.includes('read_sponsor_media') && messagingFunction.includes("eq('purpose','sponsor')"), 'Sponsor photos must use the private media flow with purpose and ownership checks.');
for (const retired of ['Choose a photo destination.', 'That action is not available.']) {
  assert.ok(!messagingFunction.includes(retired) && !productFunction.includes(retired) && !sponsorScreen.includes(retired) && !profileEditor.includes(retired), `Retired system copy must be removed: ${retired}`);
}
assert.ok(messagingFunction.includes('Select what this photo is for.') && productFunction.includes('We could not complete that request.'), 'Photo and unsupported-action errors must use plain human copy.');
assert.ok(feedService.includes("'sponsor_showcase_feed'") && productService.includes('fetchSponsorShowcase') && institutionService.includes('state_name: string | null'), 'Public showcase, sponsor API and institution state directory must be connected.');
assert.ok(app.includes("label: 'Sponsor Portal'") && app.includes("sponsor: 'Sponsor Portal'") && app.includes("content.includes('sponsor portal')"), 'Sponsor Portal navigation, title and notification routing must be connected.');
assert.ok(app.includes('onSponsor') && app.includes('Sponsor Portal') && sponsorScreen.includes('fetchSponsorShowcase') && sponsorScreen.includes('createSponsorRequest') && sponsorScreen.includes('getSponsorWorkspace') && sponsorScreen.includes('saveSponsorProfile'), 'Sponsor Portal UI must connect the public showcase and signed-in sponsor workspace.');
for (const marker of ['Showcase', 'My Sponsor Space', 'Loading contributions…', 'Couldn\'t load contributions. Try again.', 'No contributions yet.', 'Reload contributions', 'You are offline', 'Clear filters', 'Filter contributions by state', 'Filter contributions by category', 'onError={() => setFailed(true)}', 'community-cover-fallback', 'Verified & fulfilled', 'Refresh contributions', 'Nigeria', 'Coming soon', 'Set up your sponsor profile', 'Organisation or group name', 'Benefactor type', 'Title or role (optional)', 'State or town', 'Submit a contribution', 'Support type', 'Target recipient country', 'Choose directory', 'Enter manually', 'Search schools or institutions', 'Contribution photo (optional)', 'Send for review', 'My submissions', 'Pending review', 'Approved', 'Fulfilled', 'Declined', 'No contributions submitted yet']) assert.ok(sponsorScreen.includes(marker), `Missing Sponsor Portal UI marker: ${marker}`);
for (const retired of ['Retry workspace', 'That action is not available', 'Showing 0 of 0 contributions', 'No published contributions yet', 'Retry contributions', 'Waiting for review']) {
  assert.ok(!sponsorScreen.includes(retired), `Retired Sponsor Portal copy must be removed: ${retired}`);
}
assert.ok(sponsorScreen.includes("role=\"tablist\"") && sponsorScreen.includes('Ghana · Coming soon') && sponsorScreen.includes('Kenya · Coming soon') && sponsorScreen.includes('South Africa · Coming soon'), 'Sponsor Portal country tabs must keep Nigeria active and show coming-soon markets.');
assert.ok(sponsorReviewPanel.includes('!isAndroidDevice() && Capacitor.getPlatform() === \'web\'') && sponsorReviewPanel.includes("roles.includes('admin') && aal === 'aal2'") && sponsorReviewPanel.includes('reviewSponsorRequest') && sponsorReviewPanel.includes('item.support_type') && sponsorReviewPanel.includes('item.target_country') && sponsorReviewPanel.includes('item.currency'), 'Sponsor review must be web-only, administrator/MFA gated and display expanded contribution classification.');
assert.ok(databaseScript.includes('sponsor contribution starts awaiting review') && databaseScript.includes('showcase view never exposes private notes or photo paths') && databaseScript.includes('target countries other than Nigeria are denied') && deployScript.includes("name==='sponsor_portal'") && deployScript.includes('20261224050000') && deployScript.includes("name==='sponsor_portal_expansion'") && deployScript.includes('legacy_save_removed') && deployScript.includes('showcase_expansion'), 'Database and deployment guards must cover the Sponsor Portal and its expansion.');
assert.ok(denoTasks.includes('tests/browser-sponsor.mjs') && androidCi.includes('tests/browser-sponsor.mjs') && sponsorBrowser.includes('Sponsor Portal') && sponsorBrowser.includes('My Sponsor Space') && sponsorBrowser.includes('Submit a contribution') && sponsorBrowser.includes('Pending review') && sponsorBrowser.includes('320') && sponsorBrowser.includes('1440'), 'Sponsor Portal browser coverage must run in the local and CI suites, exercise the redesigned flow and check mobile to desktop widths.');
assert.ok(/html,\s*body,\s*#root\s*\{[^}]*overflow-x:\s*clip;/.test(uxPolish) && /body\s*\{\s*min-height:\s*100svh;\s*overflow-x:\s*clip;/.test(uxPolish) && uxPolish.includes(':where(#root *)') && uxPolish.includes('min-width: 0') && uxPolish.includes('.account-tabs,') && uxPolish.includes('.social-feed-tabs,') && uxPolish.includes('.sponsor-tabs,') && uxPolish.includes('.sponsor-country-tabs') && uxPolish.includes('max-width: 100%'), 'Global mobile width guards and horizontal tab rows must prevent page overflow without turning body/root into scroll containers that break sticky headers.');
assert.ok(sponsorStyles.includes('.sponsor-tabs') && sponsorStyles.includes('.sponsor-country-tabs') && sponsorStyles.includes('.sponsor-filter-pair') && sponsorStyles.includes('var(--') && !/#[0-9a-fA-F]{3,8}\b/.test(sponsorStyles), 'Sponsor Portal styles must be token-driven and use horizontal tab rows and responsive filters.');
for (const marker of ['.profile-editor-avatar', '.profile-editor-avatar-row', '.profile-editor-photo-actions', '.profile-editor-field', '.profile-location-row', '.profile-visibility-title', '.profile-visibility-row', '.profile-editor-save']) assert.ok(uxPolish.includes(marker), `Missing Profile Editor style marker: ${marker}`);
assert.ok(uxPolish.includes('--safe-area-inset-top') && uxPolish.includes('--ux-mobile-safe-top') && uxPolish.includes('position: sticky') && uxPolish.includes('top: var(--ux-mobile-topbar-offset)') && uxPolish.includes('var(--ux-desktop-topbar-height)') && uxPolish.includes('.settings-detail-heading'), 'Mobile chrome and settings sub-page headers must use injected safe-area insets and top app bar height.');
assert.ok(/\.topbar\s*\{[^}]*background:\s*var\(--surface\);/.test(uxPolish) && /\.auth-mode \.topbar\s*\{[^}]*background:\s*var\(--surface\);/.test(uxPolish) && /\.settings-detail-heading\s*\{[^}]*background:\s*var\(--bg\);/.test(uxPolish), 'The top app bar and sticky Settings detail header must use opaque surface backgrounds so scrolled content cannot show through the status-bar area.');
assert.ok(capacitorConfig.includes("SystemBars") && capacitorConfig.includes("style: 'LIGHT'") && capacitorConfig.includes("insetsHandling: 'css'") && capacitorConfig.includes("initialViewportFitValueHint: 'cover'"), 'Capacitor SystemBars must set a legible status bar style and inject safe-area CSS variables for edge-to-edge Android.');
assert.ok(androidSettingsGradle.includes("':capacitor-camera'") && androidSettingsGradle.includes("':capacitor-geolocation'") && androidSettingsGradle.includes("':capacitor-share'") && androidBuildGradle.includes("project(':capacitor-camera')") && androidBuildGradle.includes("project(':capacitor-geolocation')") && androidBuildGradle.includes("project(':capacitor-share')"), 'Android must link the Camera, Geolocation and Share Capacitor plugins used by the app.');
assert.ok(androidManifest.includes('com.google.android.gms.metadata.ModuleDependencies') && androidManifest.includes('photopicker_activity:0:required'), 'Android manifest must enable the Photo Picker backport via Google Play services.');

// Commit A: mobile switches, APK staff removal, intro replay, screenshot scope, compact layouts and taxonomy.
assert.ok(settingsToggle.includes('role="switch"') && settingsToggle.includes('aria-checked') && uxPolish.includes('.settings-toggle-track') && uxPolish.includes('var(--teal)') && !uxPolish.slice(uxPolish.indexOf('.settings-toggle {'), uxPolish.indexOf('/* Compact section headers')).includes('#'), 'Notification switches must use accessible roles and shared design tokens.');
assert.ok(!/input type="checkbox" role="switch"/.test(await readFile(new URL('src/components/AccountSections.tsx', root), 'utf8')), 'Raw square checkboxes must be replaced by mobile switches.');
assert.doesNotMatch(app+accountSections+apkSponsor+productService,/Staff tools|AdminConsole|staffQueue|get_product_review_queue|review_payout|save_sponsor_profile|create_sponsor_request|My Sponsor Space|sponsor-profile-form/i);
for(const marker of ['Impact Showcase','Become a sponsor','VITE_SPONSOR_SITE_URL','fetchSponsorShowcase']) assert.ok(apkSponsor.includes(marker));
for(const marker of ['review_payout','review_news_submission','moderate_community_post','review_community_occupation_request']) assert.ok(desk.includes(marker));
for(const target of ['admin','landing','sponsor']) {
  const readme = await readFile(new URL(`web/${target}/README.md`,root),'utf8');
  for(const marker of [`web/${target}`, 'Root Directory','Vite','dist']) assert.ok(readme.includes(marker));
}
assert.ok(app.includes('intro-overlay') && app.includes('replayingIntroduction') && onboarding.includes('replay = false') && onboarding.includes('Done <Check size={18}/>'), 'Introduction replay must be an authenticated dismissible overlay that does not start login/signup.');
assert.ok(!app.includes("next === 'earn' ? 'payment'") && !sessionGuard.includes("hash === 'earn' ? 'payment'"), 'Earn browsing must not force screenshot protection.');
assert.ok(mainActivity.includes('Arrays.asList("kyc", "kyc-correction", "otp", "password", "payment", "seed-phrase", "lock")') && !mainActivity.includes('delete-account'), 'Only KYC, OTP, password, payment/payout, seed-phrase and lock secret entry routes force protection.');
assert.ok(mainActivity.includes('getBoolean(SCREENSHOTS_ALLOWED_KEY, true)') && !mainActivity.includes('getBoolean(SCREENSHOTS_ALLOWED_KEY, false)'), 'Screenshots must start allowed and only be blocked by an explicit user choice or a protected route.');
assert.ok(!/android:(?:windowLightNavigationBar|enforceNavigationBarContrast)/.test(apkThemeStyles), 'API-gated system bar attributes must be applied at runtime instead of in base values/styles.xml for minSdk 24.');
assert.ok(mainActivity.includes('Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q') && mainActivity.includes('setNavigationBarContrastEnforced(false)') && mainActivity.includes('WindowCompat.getInsetsController') && mainActivity.includes('setAppearanceLightNavigationBars(true)') && mainActivity.includes('setAppearanceLightStatusBars(true)'), 'MainActivity must configure navigation bar contrast and dark icon appearance on the light bars with API guards.');
assert.ok(mainActivity.includes('WindowCompat.setDecorFitsSystemWindows(window, false)') && mainActivity.includes('R.color.signal_surface') && !mainActivity.includes('applySystemBarInsets') && !mainActivity.includes('setOnApplyWindowInsetsListener') && !mainActivity.includes('android.R.id.content') && !mainActivity.includes('androidx.core.graphics.Insets') && !mainActivity.includes('WindowInsetsCompat'), 'MainActivity must draw edge-to-edge and rely on the SystemBars plugin CSS insets instead of padding the native content view a second time.');
assert.ok(apkThemeStyles.includes('signal_surface') && apkThemeStyles.includes('windowLightStatusBar">true') && signalColors.includes('signal_surface'), 'The host theme must match the light product surface and draw dark system bar icons.');
assert.ok(!app.includes('className="privacy-hero"') && !app.includes('className="trust-banner"') && !app.includes('Reviewed and privacy-checked.') && !app.includes('Manage contact sharing and privacy requests.') && app.includes('No approved summaries yet') && app.includes('PrivacyRequestsPanel') && privacyRequestsPanel.includes('Submit a privacy request') && app.includes('compact-section-head'), 'Explore and Privacy must skip promo cards while Trust keeps a compact header.');
assert.ok(app.includes('product-area-compact-help') && !app.includes('Approved local services') && !app.includes('Explore reviewed providers by service and area.') && app.includes('Listings appear here after review. You can submit a service below.') && app.includes('service-directory-panel') && app.includes('service-directory-card'), 'Local services must remove promo banners and intro copy while keeping a compact Help row and directory cards.');
assert.ok(productService.includes('function cleanServiceDescription') && productService.includes('/^\\s*QA sample listing\\.\\s*/i') && productService.includes('description: cleanServiceDescription(item.description)') && productService.includes('.map(cleanServiceListing)'), 'Product service reads must strip legacy QA sample listing prefixes before display.');
assert.ok(uxPolish.includes(".product-area-layout[data-area='services'] .product-workspace .service-directory-panel") && uxPolish.includes('padding: 0;') && uxPolish.includes(".product-area-layout[data-area='services'] .product-workspace .service-directory-card") && uxPolish.includes('calc(var(--radius) * 1.25)'), 'Local services must remove nested panel padding and use comfortable token-driven card padding.');
assert.ok(communityWorkspace.includes('community-category-chips') && communityWorkspace.includes('aria-label="Filter groups by category"') && !communityWorkspace.includes('aria-label="Filter groups by category" value='), 'Communities category picker must use light-theme filter chips instead of a native dark select.');
assert.ok(cryptoComingSoon.includes('Crypto Earn — Coming soon') && cryptoComingSoon.includes('Crypto value can go down. Yield is variable and provided by third-party protocols. You control your keys.') && ['ETH','BNB','USDT','SOL','BASE'].every(symbol => cryptoComingSoon.includes(`symbol: '${symbol}'`)) && cryptoComingSoon.includes('Non-custodial Send, Receive and Swap') && cryptoComingSoon.includes('Sponsored Learn-to-Earn lessons') && cryptoComingSoon.includes('Variable third-party Earn yield') && cryptoComingSoon.includes('Notify me') && cryptoComingSoon.includes('Back to Earn') && cryptoComingSoon.includes("You're on the list. We'll notify you when Crypto Earn is ready.") && cryptoComingSoon.includes('Request received') && cryptoComingSoon.includes('Sign in to get notified') && cryptoComingSoon.includes("You're offline. Check your connection and try again.") && cryptoComingSoon.includes('fetchCryptoInterestStatus') && cryptoComingSoon.includes('registerCryptoInterest') && !cryptoComingSoon.includes('onNotifications') && !cryptoComingSoon.includes('Open official source') && communityWorkspace.includes("if (area === 'crypto') return") && communityWorkspace.includes("if (area === 'crypto') { setLoading(false); setSectionReady(false); setErrorMessage(''); return; }") && !communityWorkspace.includes('crypto_campaign_feed') && !communityWorkspace.includes('crypto-campaign-list') && !communityWorkspace.includes('onNotifications'), 'Crypto Earn must be a static coming-soon preview with bundled icons, the exact risk note, inline notification interest with Request received confirmation and no campaign link fetching.');
assert.ok(apkSponsor.includes('sponsor-panel-actions') && apkSponsor.includes('sponsor-country-tabs') && apkStyles.includes('.sponsor-panel-actions') && apkStyles.includes('scroll-snap-type: x proximity'), 'The APK Sponsor page must keep refresh in the header row and allow horizontal country tab scrolling.');
assert.ok(communityWorkspace.includes('communityCoverIcons') && communityWorkspace.includes('community-cover-icon') && !communityWorkspace.includes("?? communityVisuals['other-local-services']") && communityWorkspace.includes('Verify account to join'), 'Community covers must fall back to distinct category icons instead of one generic photo, and the verify-to-join button must stay enabled and readable.');
assert.ok(communityWorkspace.includes("onVerification({ mode: 'identity', category: 'individual', communityId: c.id, communityName: c.name })") && communityWorkspace.includes("onVerification({ mode: 'work', category: occupationAccess?.category ?? 'artisan', occupation: occupationAccess?.occupation ?? undefined, communityId: c.id, communityName: c.name })") && communityWorkspace.includes("onVerification({ mode: 'identity', category: 'individual' }, { origin: 'services' })") && communityWorkspace.includes('data-community-id={c.id}') && communityWorkspace.includes('element.dataset.communityId === communityFocusId') && communityWorkspace.includes('card.focus({ preventScroll: true })') && app.includes('openAccountView') && app.includes("openAccountView('verification'") && app.includes('communityFocusId={communityFocusId}') && app.includes('communityFocusHandled'), 'Communities and Services verification actions must open Verification directly with identity or work intent, and return focus to the originating group card.');
assert.ok(kycEntryScreen.includes('verificationIntent') && kycEntryScreen.includes('autoOpenedIntent') && kycEntryScreen.includes("initialCategory={verificationIntent?.category ?? (verificationIntent?.mode === 'work' ? 'artisan' : 'individual')}") && kycEntryScreen.includes("initialOccupation={verificationIntent?.occupation ?? ''}") && kycEntryScreen.includes('Back to verification') && kycEntryScreen.includes('setShowWorkspace(true)') && kycPanel.includes("initialCategory = 'individual'") && kycPanel.includes("initialOccupation = ''") && kycPanel.includes('useState(initialCategory)') && kycPanel.includes('defaultValue={initialOccupation}'), 'Verification intent must auto-open the KYC workspace once with the requested category and occupation presets without reopening after Back to verification.');
for (const slug of ['developers','frontend-developers','backend-developers','software-engineers','phone-laptop-repair','barbers','hairdressers','wig-sellers','pedicurists','plumbers','electricians','vulcanizers','dispatch-riders','gadget-electronics-sellers','student-groups','food-sellers','catering-services']) assert.ok(taxonomyMigration.includes(`'${slug}'`), `Missing Nigerian community taxonomy subgroup: ${slug}`);
assert.ok(databaseScript.includes('Nigerian community taxonomy') && deployScript.includes("name==='community_taxonomy'"), 'Database and deployment checks must cover the expanded taxonomy.');

// Expanded profile and Settings subpages.
assert.ok(app.includes("onAuthenticated={()=>setRoute('home')}") && app.includes('navTo(\'notifications\')') && !app.includes("currentRoute === 'account' ? 'home'"), 'Successful authentication must land on Home and the notification bell must open Notifications directly.');
assert.ok(accountSections.includes('Notifications') && accountSections.includes('Appearance & interaction') && accountSections.includes('About & Legal') && accountSections.includes('Community standards') && accountSections.includes('Privacy & controls') && accountSections.includes('Open system settings') && accountSections.includes('Device notifications are off') && accountSections.includes('Notification settings could not be loaded.'), 'Settings must expose dedicated notification controls, permission refresh and Community standards & legal links.');
assert.ok(accountSections.includes('ProfileVisibilityEditor') && accountSections.includes("title: 'Profile visibility'") && !accountSections.includes('Privacy & account controls') && !accountSections.includes('Contact & account data') && (accountSections.match(/title: 'Privacy & controls'/g)||[]).length===1 && accountSections.includes('Contact sharing') && accountSections.includes('privacyRequests'), 'Settings must deduplicate privacy rows into one Privacy & controls sub-page and split Profile visibility from Edit profile.');
assert.ok(accountSections.includes('Settings & privacy') && accountSections.includes('settings-home-header') && accountSections.includes('aria-label="Search settings"') && accountSections.includes('No matching settings.') && accountSections.includes('settings-row-icon'), 'Settings home must use one compact header with a working search, icon rows and grouped sections.');
for (const section of ['settings-account-title">Account<', 'settings-preferences-title">Preferences<', 'settings-audience-title">Audience & visibility<', 'settings-payments-title">Payments & rewards<', 'settings-information-title">Your information<', 'settings-legal-title">About & Legal<']) assert.ok(accountSections.includes(section), `Missing grouped Settings section: ${section}`);
assert.ok((accountSections.match(/Notifications<\/h2>/g) || []).length === 0, 'Settings must not show a duplicated Notifications card heading.');
assert.ok(accountSections.includes("view === 'about'") && accountSections.includes("view === 'privacyPolicy'") && accountSections.includes('About Project Goke') && accountSections.includes('Privacy Policy') && accountSections.includes('Our name') && accountSections.includes('Our aim') && accountSections.includes('<h3>{BRAND_NAME}</h3>') && accountSections.includes('<p>{BRAND_MOTTO}</p>') && accountSections.includes('<p>{BRAND_MEANING}</p>') && accountSections.includes('<p>{BRAND_AIM}</p>') && accountSections.includes('Full privacy policy') && accountSections.includes('privacyPolicyUrl &&') && accountSections.includes('Project Goke and your privacy') && accountSections.includes('This plain-language summary explains how Project Goke handles your information and the choices you have.') && accountSections.includes('Only you and the intended recipient can see your private messages. Verification documents are private and seen only by our review team.') && !accountSections.includes('not the final legal policy') && !accountSections.includes('while the app is in development') && !accountSections.includes('access-controlled') && !accountSections.includes('end-to-end encrypted'), 'Settings must expose About Project Goke and a plain-language Privacy Policy view with the brand meaning.');
assert.ok(brandSource.includes("BRAND_NAME = 'Project Goke'") && brandSource.includes("BRAND_MOTTO = 'Awaken. Arise. Impact.'") && brandSource.includes("BRAND_AIM = 'To awaken hope, connect people and students with real opportunities, and help them arise and make an impact.'") && brandSource.includes("BRAND_MEANING = 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́, meaning to rise, ascend, and increase. It reflects our aim: to awaken hope, help people arise, and make an impact across Nigeria and Africa.'"), 'Shared brand constants must preserve the exact motto, aim and Yoruba name meaning.');
assert.ok(accountSections.includes('BRAND_NAME') && accountSections.includes('BRAND_MOTTO') && accountSections.includes('BRAND_MEANING') && accountSections.includes('BRAND_AIM'), 'Settings About and Privacy Policy must reuse the shared brand constants.');
assert.ok(!notificationInbox.includes('admin_notice') && !notificationInbox.includes('get_account_access') && !notificationInbox.includes('Send an administrator update'), 'The APK inbox must not expose administrator tooling.');
const messagingPanelSource = await readFile(new URL('src/components/MessagingPanel.tsx', root), 'utf8');
assert.ok(!messagingPanelSource.includes('get_account_access') && !messagingPanelSource.includes('moderator') && !messagingPanelSource.includes('moderate:'), 'The APK messaging panel must not expose moderator tooling.');
assert.ok(apkSponsor.includes('sponsor-country-tabs') && apkSponsor.includes('Nigeria') && apkSponsor.includes('Coming soon') && apkStyles.includes('.sponsor-country-tabs'), 'The APK Sponsor page must show the read-only country tabs with Coming soon markets.');
assert.ok(!signUpScreen.includes('auth-release') && !signUpScreen.includes('>Preview<') && !uxPolish.includes('.auth-release'), 'Auth screens must not show Preview or developer release labels.');
assert.ok((accountSections.match(/Open system settings\s*<\/button>/g)||[]).length===1 && accountSections.includes('notificationCategories') && !accountSections.includes('settings-bottom-notice'), 'Notification settings must show one permission card and no repeated system notice.');
assert.ok(interactionSettings.includes('SettingsToggle') && !interactionSettings.includes('type="checkbox"') && interactionSettings.includes('Vibrate on tap.') && !interactionSettings.includes('Motion follows your device accessibility settings.') && !interactionSettings.includes('supported Android devices'), 'Touch feedback must use the shared pill switch with short human copy and no device/developer explanation.');
assert.ok(screenshotSettings.includes('Turn off to block screenshots. Verification, codes and payment screens stay protected either way.') && !screenshotSettings.includes('app switcher') && !screenshotSettings.includes('FLAG_SECURE'), 'Screenshot control must use short human privacy copy without platform internals.');
const screenshotProtectionLib = await readFile(new URL('src/lib/screenshotProtection.ts', root), 'utf8');
assert.ok(screenshotProtectionLib.includes('if (!screenshotSettingsAvailable()) return true;'), 'Without the native plugin the app must report screenshots as allowed rather than pretending a block it cannot apply.');
assert.ok(!accountSections.includes('Choose whether to allow') && !accountSections.includes('Android notification settings could not be opened') && !accountSections.includes('Notification controls are available in the Android app') && !accountSections.includes('Motion follows'), 'Settings sub-pages must not show system or developer explanations.');
assert.ok(accountSections.includes('aria-label={detailBackLabel}') && accountSections.includes('settings-detail-heading') && accountSections.includes('onOpenView') && accountSections.includes('onDetailBack') && !accountSections.includes('aria-label="Back to Settings"') && !accountSections.includes('setAccountDetail') && app.includes('detailBackLabel={accountBackLabel(accountRoute)}') && app.includes('openAccountView') && app.includes('accountRouteFromState') && app.includes("!((screen === 'account' && currentUser) || screen === 'home' || screen === 'notifications')") && accountRouting.includes('HOME_ACCOUNT_ROUTE') && accountRouting.includes('accountRouteFromState') && accountRouting.includes('accountBackLabel') && accountRouting.includes("return 'Back to Settings'") && accountRouting.includes("return 'Back to Notifications'") && accountRouting.includes("return 'Back to Communities'") && accountRouting.includes("return 'Back to Services'"), 'Settings sub-pages must use controlled history routing with contextual back labels, safe state fallbacks and one compact header while hiding the outer duplicated heading for signed-in accounts and Home.');
assert.ok(accountSections.includes('SettingsInfoRow') && accountSections.includes('settings-row-icon') && accountSections.includes('settings-row-copy') && stylesCss.includes('.settings-row,.settings-readonly-row{display:flex;align-items:center;gap:12px') && !accountSections.includes('trust-banner'), 'Every Settings row, including legal rows, must share the left icon column and copy alignment in a compact grouped layout.');
assert.ok(accountSections.includes("view === 'trust'") && accountSections.includes('settings-detail-card') && accountSections.includes('Community standards') && accountSections.includes('Report concerns') && accountSections.includes('Safety guidance') && accountSections.includes('Reviews and appeals') && !accountSections.includes('View trust & safety') && accountSections.includes("onClick={() => navigate('trust')}"), 'Trust & safety must open as a compact Settings sub-page with back navigation and no oversized promo card.');
assert.ok(stylesCss.includes('.settings-detail-card section') && stylesCss.includes('.settings-detail-card section+section'), 'Trust & safety detail sections must use compact token-driven spacing and dividers.');
assert.ok(app.includes('className="home-header"') && app.includes('<h1 id="page-title" tabIndex={-1}>Home</h1>') && app.includes('Find local services, communities and opportunities.') && !app.includes('home-summary') && !app.includes('Find the help and opportunities you need.'), 'Home must render one compact header with a single title instead of a duplicate breadcrumb or marketing hero.');
assert.ok(stylesCss.includes('.home-header{display:flex') && stylesCss.includes('.home-header-copy{flex:0 0 auto;width:100%}') && stylesCss.includes('.home-shortcuts{grid-template-columns:repeat(2,minmax(0,1fr))') && stylesCss.includes('.home-shortcut-copy span{font-size:11px;line-height:1.35;color:var(--muted);white-space:normal;overflow-wrap:anywhere}') && stylesCss.includes('.home-shortcut-arrow{flex:0 0 auto;margin-left:auto;color:var(--teal)}') && stylesCss.includes('.home-loading span{height:76px'), 'Home actions must sit directly below the intro on mobile without inheriting the desktop flex basis, and quick cards must keep their wrapping two-column layout.');
assert.ok(uxPolish.includes('.home-header h1') && uxPolish.includes('.main-content .home-header p') && uxPolish.includes('.home-shortcuts {\n    grid-template-columns: repeat(2, minmax(0, 1fr));'), 'Home mobile header and two-column quick cards must stay compact across breakpoints.');
assert.ok(uxPolish.includes('.auth-card h2') && uxPolish.includes('font-size: 22px;') && uxPolish.includes('.auth-form input {') && uxPolish.includes('font-size: 16px;') && uxPolish.includes('.auth-form .auth-submit {') && uxPolish.includes('font-size: 14px;') && uxPolish.includes('.auth-tabs button {') && !stylesCss.includes('.auth-card h2{font-size:27px'), 'Mobile auth screens must use one compact Manrope scale for headings, labels, inputs and actions.');
assert.ok(uxPolish.includes('.auth-mode .topbar {') && uxPolish.includes('height: calc(var(--ux-desktop-topbar-height) + var(--ux-mobile-safe-top));') && uxPolish.includes('padding-top: var(--ux-mobile-safe-top);') && !stylesCss.includes('.auth-mode .topbar{height:68px') && !stylesCss.includes('.auth-mode .topbar{height:63px'), 'The top app bar safe-area offset must be applied once for auth and app screens.');
assert.ok(indexHtml.includes('height:100dvh') && indexHtml.includes('overflow:hidden') && indexHtml.includes('#boot-splash::before,#boot-splash::after{content:none;display:none}') && indexHtml.includes('#boot-splash.is-dismissing{opacity:0;pointer-events:none}') && main.includes('SPLASH_FADE_MS = 200') && main.includes("splash.classList.add('is-dismissing')") && main.includes('SPLASH_FALLBACK_MS = 4000'), 'Splash must lock the viewport, hide pseudo-element artifacts and fade out smoothly without leaving a white strip.');
assert.ok(authAccess.includes('passwordFocusKey') && authAccess.includes("step === 'password' || passwordFocusKey === focusKey") && authAccess.includes('onFocus={() => setPasswordFocusKey(focusKey)}') && authAccess.includes('onBlur={() => setPasswordFocusKey(null)}') && signUpScreen.includes('onPasswordFocus') && signUpScreen.includes('onPasswordBlur'), 'Ordinary auth screens must stay capturable and only protect password entry while a password field holds focus.');
const onboardingBrowser = await readFile(new URL('tests/browser-onboarding.mjs', root), 'utf8');
assert.ok(!authAccess.includes('auth-footnote') && !authAccess.includes('Email verification') && !authAccess.includes('Mail') && authAccess.includes('auth-bottom'), 'The login and account cards must not show a permanent Email verification row; only the real verification screen describes the code flow.');
assert.ok(app.includes("const signedOutAccount = screen === 'account' && !currentUser") && app.includes('{!signedOutAccount && ('), 'Unauthenticated account screens must keep a clean top bar without notification, account or navigation controls.');
assert.ok(/\.intro\s*\{\s*padding-top:\s*max\(20px,\s*var\(--ux-mobile-safe-top\)\);/.test(uxPolish) && uxPolish.includes('padding-bottom: max(20px, var(--ux-mobile-safe-bottom));') && uxPolish.includes('calc(24px + var(--ux-mobile-safe-bottom))'), 'The introduction and auth screens must pad from the injected safe-area tokens so the header clears the status bar and the footers clear the navigation bar.');
assert.ok(indexHtml.includes("document.documentElement.classList.add('signal-boot')") && indexHtml.includes('html.signal-boot,html:has(#boot-splash)') && indexHtml.includes('html.signal-boot #root,body:has(#boot-splash) #root') && main.includes("classList.remove('signal-boot')"), 'The splash must lock html/body/#root with a class-based boot lock that does not depend on :has() support and release it when the splash is removed.');
assert.ok(onboardingBrowser.includes('Splash boot lock class must be present before first paint') && onboardingBrowser.includes('Splash must freeze html, body and #root while booting') && onboardingBrowser.includes('Splash boot lock must lift when the splash is removed') && onboardingBrowser.includes('Introduction header must sit below the 28px status-bar inset') && onboardingBrowser.includes('Introduction footer must clear the 24px navigation-bar inset') && onboardingBrowser.includes('Sign-up footer links must stay tappable above the navigation bar') && onboardingBrowser.includes('Login must not show a stray Email verification row') && onboardingBrowser.includes('Unauthenticated top bar hides notifications and account controls'), 'Onboarding browser coverage must prove the splash boot lock, introduction/auth safe areas and the clean unauthenticated login card.');
assert.ok(app.includes('onSensitiveRoute={setProtectedForRoute}') && communityWorkspace.includes('setPayoutProtection') && communityWorkspace.includes("onSensitiveRoute(active ? 'payment' : null)") && communityWorkspace.includes('onFocus={() => setPayoutProtection(true)}') && communityWorkspace.includes('onBlur=') && communityWorkspace.includes('onSubmit={e => { setPayoutProtection(true);'), 'Payout credential entry must narrow screenshot protection to the payment route only while the withdrawal form is active.');
assert.ok(cryptoComingSoon.includes('Custom tokens are not supported yet. Support for adding custom tokens is coming in a later update.') && cryptoComingSoon.includes('crypto-coming-tokens') && uxPolish.includes('.crypto-coming-tokens') && uxPolish.includes('.crypto-coming-confirmed') && uxPolish.includes('.crypto-coming-error'), 'Crypto Earn must state that custom tokens are coming in a later update and style the inline interest confirmation and error states.');
assert.ok(screenshotProtectionLib.includes('return result.allowed !== false;') && screenshotSettings.includes('useState(true)') && screenshotSettings.includes("Block screenshots and screen previews? You won't be able to capture this app."), 'The screenshot preference must default to allowed and only warn when the user turns it off.');
assert.ok(!notificationInbox.includes('enableDeviceNotifications') && !notificationInbox.includes('Device notifications'), 'Notification inbox must not duplicate device notification controls.');
assert.ok(notificationInbox.includes('notification-heading') && notificationInbox.includes('Mark all read') && notificationInbox.includes('Search notifications') && notificationInbox.includes('aria-label="Refresh inbox"') && notificationInbox.includes('notification-search') && notificationInbox.includes('Today') && notificationInbox.includes('Earlier') && notificationInbox.includes('You’re all caught up'), 'Notification inbox must expose a compact header with search, Mark all read and refresh while preserving groups and states.');
assert.ok(messagingBrowser.includes('Mark all read') && messagingBrowser.includes('notification-heading') && messagingBrowser.includes('No matching notifications') && messagingBrowser.includes('Earlier group appears for older notifications'), 'Messaging browser coverage must verify compact notification header, search and broken-down groups.');
assert.ok(profileEditor.includes('Change photo') && profileEditor.includes('Choose from gallery') && profileEditor.includes('Take photo') && profileEditor.includes('profile-editor-avatar') && profileEditor.includes('Full name') && profileEditor.includes('Username or handle (optional)') && profileEditor.includes('Bio / About (optional)') && profileEditor.includes('School attended (optional)') && profileEditor.includes('Relationship status') && profileEditor.includes('City / Area') && profileEditor.includes('Allow Project Goke to use your location') && profileEditor.includes('Your exact location stays private. Your profile only shows your city or area.') && profileEditor.includes('Location enabled. Your public profile shows city or area only.') && profileEditor.includes('Location is off. You can still enter your city manually.') && profileEditor.includes("label: 'About'") && profileEditor.includes("label: 'City / Area'") && profileEditor.includes("label: 'Profile photo'") && profileEditor.includes("label: 'Only me'") && profileEditor.includes('Save changes') && profileEditor.includes('Profile saved.'), 'Edit Profile must cover photo change, stacked fields, location consent, visibility labels and save feedback.');
assert.ok(!profileEditor.includes('Retry') && !profileEditor.includes('Display name') && !profileEditor.includes('Upload photo') && !profileEditor.includes('precise location is not stored') && !profileEditor.includes('Location access was not granted'), 'Edit Profile must remove retired labels, technical location copy and floating retry controls.');
assert.ok(profileEditor.includes("useState<LocationStatus>('idle')") && profileEditor.includes("'checking'") && profileEditor.includes('onAppResume') && profileEditor.includes('requestLocationAccess') && profileEditor.includes('Save visibility') && profileEditor.includes('profile-editor-feedback') && profileEditor.includes('type Feedback') && locationPermission.includes('checkPermissions') && locationPermission.includes('requestPermissions') && locationPermission.includes('appStateChange') && locationPermission.includes('visibilitychange'), 'Edit Profile location permission must use one status source, app-resume checks and a single feedback banner.');
assert.ok(settingsBrowser.includes('Change photo') && settingsBrowser.includes('Full name') && settingsBrowser.includes('Profile saved.') && settingsBrowser.includes('.profile-visibility select') && settingsBrowser.includes("name:'Profile visibility'") && settingsBrowser.includes("name:'Privacy & controls'") && settingsBrowser.includes('Settings & privacy') && settingsBrowser.includes('Your exact location stays private. Your profile only shows your city or area.') && settingsBrowser.includes('Location enabled. Your public profile shows city or area only.') && settingsBrowser.includes('Location is off. You can still enter your city manually.') && settingsBrowser.includes('--safe-area-inset-top') && settingsBrowser.includes('profile-editor-feedback.error') && settingsBrowser.includes('profile-editor-feedback.success') && settingsBrowser.includes("Couldn't save your changes. Try again.") && settingsBrowser.includes('This action is unavailable. Check permissions, membership, attachment and conversation status.') && settingsBrowser.includes('profile-editor-avatar img') && settingsBrowser.includes('320') && settingsBrowser.includes('1440') && settingsBrowser.includes('https://localhost/#account'), 'Settings browser coverage must exercise redesigned profile fields, location grant/revocation state, safe-area headers, saved/failed feedback, photo fallback and mobile to desktop widths on the Account route.');
for (const marker of ['takePhoto','chooseFromGallery','CameraResultType.Uri','saveToGallery: false','targetWidth','targetHeight','OS-PLUG-CAMR-0003','OS-PLUG-CAMR-0005','OS-PLUG-CAMR-0006','OS-PLUG-CAMR-0007','OS-PLUG-CAMR-0013','OS-PLUG-CAMR-0020']) assert.ok(profilePhoto.includes(marker), `Missing native profile photo picker marker: ${marker}`);
assert.ok(expandableBio.includes('ResizeObserver') && expandableBio.includes('scrollHeight > node.clientHeight') && expandableBio.includes('aria-expanded={expanded}') && expandableBio.includes('moreLabel') && expandableBio.includes('lessLabel') && uxPolish.includes('-webkit-line-clamp: 3') && uxPolish.includes('.expandable-bio-text.is-expanded') && uxPolish.includes('.profile-editor-bio-preview') && socialComponent.includes("import ExpandableBio from './ExpandableBio'") && socialComponent.includes('moreLabel="See more"') && profileEditor.includes("import ExpandableBio from './ExpandableBio'") && profileEditor.includes('profile-editor-bio-preview') && profileEditor.includes('moreLabel="Read more"') && socialBusinessBrowser.includes('same-day availability for urgent jobs across Lagos.') && socialBusinessBrowser.includes("name:'See more'") && socialBusinessBrowser.includes("name:'Show less'") && settingsBrowser.includes("name:'Read more'") && settingsBrowser.includes('profile-editor-bio-preview'), 'Profile About and Edit profile preview must clamp long bios to three lines with accessible See more/Read more expansion and browser coverage.');
assert.ok(settingsBrowser.includes('Settings exposes exactly thirteen interactive rows') && settingsBrowser.includes("['Edit profile','Edit profile']") && settingsBrowser.includes("['Change password','Change password']") && settingsBrowser.includes("['Verification','Verification']") && settingsBrowser.includes("['Security','Security']") && settingsBrowser.includes("['Notifications','Notifications']") && settingsBrowser.includes("['Appearance & interaction','Appearance & interaction']") && settingsBrowser.includes("['Profile visibility','Profile visibility']") && settingsBrowser.includes("['Plan & Billing','Plan & Billing']") && settingsBrowser.includes("['Early Access','Early Access']") && settingsBrowser.includes("['Privacy & controls','Privacy & controls']") && settingsBrowser.includes("['Community standards','Trust & safety']") && settingsBrowser.includes("['About Project Goke','About Project Goke']") && settingsBrowser.includes("['Privacy Policy','Privacy Policy']") && settingsBrowser.includes('Awaken. Arise. Impact.') && settingsBrowser.includes('Gòkè / Gọ́kẹ́') && settingsBrowser.includes('About shows the exact motto, Yoruba meaning and aim') && settingsBrowser.includes('Privacy Policy keeps the Project Goke meaning and plain-language summary') && settingsBrowser.includes('page.goBack()') && settingsBrowser.includes('Reopening Settings after leaving a detail resets') && settingsBrowser.includes('Unknown account views fall back to the Settings home') && settingsBrowser.includes('Unknown origins fall back to the Settings back label'), 'Settings browser coverage must audit all thirteen rows, About and Privacy Policy brand meaning, on-screen and system Back, stale-view reset and malformed history fallbacks.');
assert.ok(productActionsBrowser.includes("name:'Back to verification'") && productActionsBrowser.includes('Back to Communities') && productActionsBrowser.includes('Back to Services') && productActionsBrowser.includes('Verify account to join opens Verification directly') && productActionsBrowser.includes('Verify your work first opens Verification directly') && productActionsBrowser.includes('Services verification opens Verification directly') && productActionsBrowser.includes("inputValue(),'individual'") && productActionsBrowser.includes("inputValue(),'artisan'") && productActionsBrowser.includes("inputValue(),'Phone repair technician'") && productActionsBrowser.includes('data-community-id') && productActionsBrowser.includes('document.activeElement'), 'Product-actions browser coverage must exercise direct Communities/Services verification, KYC presets, Back to Communities focus return and Back to verification behavior.');
assert.ok(messagingBrowser.includes('Back to Notifications') && messagingBrowser.includes('Verification notification does not dump users on generic Settings') && messagingBrowser.includes('System back returns to Notifications'), 'Messaging browser coverage must prove verification notifications return to Notifications via both on-screen and system Back.');
assert.ok(uiPolishBrowser.includes('get_crypto_interest_status') && uiPolishBrowser.includes('--safe-area-inset-top') && uiPolishBrowser.includes('Crypto Earn — Coming soon') && uiPolishBrowser.includes('elementFromPoint') && uiPolishBrowser.includes("htmlOverflow === 'clip'") && uiPolishBrowser.includes('topbarBackground') && uiPolishBrowser.includes('.settings-detail-heading') && uiPolishBrowser.includes('Scrolled Crypto content must remain behind the opaque top bar') && uiPolishBrowser.includes('Sticky Settings sub-page heading must sit directly below the top bar'), 'UI polish browser coverage must verify opaque safe-area sticky chrome over scrolled Crypto and Settings sub-pages.');
assert.ok(profileEditor.includes('Photo not changed.') && profileEditor.includes('Camera permission is needed to take a photo.') && profileEditor.includes('onError={() => setPhotoPreviewFailed(true)}') && profileEditor.includes('PROFILE_SAVE_ERROR'), 'Profile photo flow must handle cancel/denied cleanly, fall back to initials on broken images and use one friendly save error.');
assert.ok(profileApi.includes("PROFILE_SAVE_ERROR = \"Couldn't save your changes. Try again.\"") && !profileApi.includes('body.error') && profileApi.includes('actionError'), 'Profile saves must never surface raw backend error text.');
assert.ok(app.includes('profile-avatar-img') && app.includes("signal:profile-photo-updated") && app.includes('fetchProfilePhoto') && profileEditor.includes("signal:profile-photo-updated"), 'The top-bar avatar must prefer the uploaded profile photo, refresh after uploads and fall back to initials only when no photo exists.');
for (const marker of [
  'create table public.private_profile_locations',
  'revoke all on public.private_profile_locations from public,anon,authenticated',
  "add column if not exists username text",
  "add column if not exists visibility jsonb",
  "purpose in ('chat','news','social','sponsor','profile')",
  'get_profile_details', 'save_profile_details', 'save_profile_photo',
  'profile_photo_unavailable', 'invalid_visibility', 'profile_details_saved',
]) assert.ok(profileMigration.includes(marker), `Missing profile expansion security marker: ${marker}`);
for (const action of ['get_profile_details','save_profile_details','save_profile_photo','save_profile_avatar']) assert.ok(productFunction.includes(`'${action}'`), `Missing profile API action: ${action}`);
assert.ok(productFunction.includes("visibility[key] === 'community'") && !productFunction.includes("private_profile_locations") && profileApi.includes('saveProfileDetails') && profileApi.includes('save_profile_avatar') && profileApi.includes("from('profile-photos')"), 'Profile visibility must be server-enforced without exposing private coordinates, and avatars must upload into the private profile-photos bucket.');
for (const marker of [
  "add column if not exists avatar_url text",
  "create or replace function public.save_profile_avatar(p_user_id uuid,p_avatar_path text)",
  "create or replace function public.get_profile_details(p_user_id uuid)",
  "create or replace function public.save_profile_details(",
  "p_display_name text default null",
  "p_avatar_object_path text default null",
  "'avatarUrl',v.avatar_url",
  "'earlySupporter',exists(select 1 from public.profile_badges b where b.user_id=p_user_id and b.badge_key='early_supporter')",
  "values('profile-photos','profile-photos',false,2097152,array['image/jpeg','image/png','image/webp'])",
  '"Profile owners can upload own photos" on storage.objects for insert to authenticated',
  '"Profile owners can read own photos" on storage.objects for select to authenticated',
  "o.bucket_id='profile-photos' and o.name=v_path and o.owner_id=p_user_id::text",
  'revoke all on function public.save_profile_avatar(uuid,text) from public,anon,authenticated;',
  'grant execute on function public.save_profile_avatar(uuid,text) to service_role;',
  'profile_avatar_saved',
  'invalid_avatar',
]) assert.ok(profileAvatarMigration.includes(marker), `Missing profile avatar security marker: ${marker}`);
assert.ok(!/grant[^;]+on function public\.save_profile_avatar[^;]+to\s+(?:anon|authenticated)/i.test(profileAvatarMigration), 'Profile avatar RPC must stay service-role only.');
assert.ok(databaseScript.includes('precise profile location is stored privately') && databaseScript.includes('browser cannot read precise profile coordinates') && databaseScript.includes('browser cannot call profile save RPC') && databaseScript.includes('avatar path outside the owner folder is denied') && databaseScript.includes('browser cannot call profile avatar RPC') && databaseScript.includes('profile details save the display name'), 'Database checks must cover profile visibility, private location access and avatar binding.');
assert.ok(deployScript.includes("name==='profile_avatar_storage'") && deployScript.includes('20261226020000') && deployScript.includes('Profile avatar storage, private bucket and server-side avatar binding verified.'), 'Deployment guards must cover the profile avatar storage migration.');
assert.ok(androidManifest.includes('android.permission.CAMERA') && androidManifest.includes('android.permission.ACCESS_FINE_LOCATION') && androidManifest.includes('android.permission.ACCESS_COARSE_LOCATION'), 'Android manifest must declare camera and location permission for profile features.');

// Commit B: free base account types, optional verified reporter group, audience-gated news and server-side submission gate.
assert.ok(studentDirectoryMigration.includes("check (account_type in ('regular', 'student'))"), 'Base account types must stay free regular/student without paid tiers.');
for (const marker of [
  "create table public.news_reporter_applications",
  "status in ('pending_review','approved','rejected')",
  "check (audience in ('regular','student'))",
  "create policy verified_device_required on public.news_reporter_applications",
  "revoke all on public.news_reporter_applications from public,anon,authenticated",
  "'news-reporters','News Reporters'",
  "'news_reporter_verified'",
  'approved_reporter_required',
  'reporter_approval_required',
  'apply_news_reporter', 'review_news_reporter',
  "create trigger news_reporter_submission_guard",
  "create trigger news_media_reporter_guard",
  "create view public.news_feed with (security_barrier=true,security_invoker=true)",
  "n.audience='student' and exists(",
]) assert.ok(reporterMigration.includes(marker), `Missing News Reporter security marker: ${marker}`);
for (const action of ['get_news_reporter_status','apply_news_reporter','get_news_reporter_queue','review_news_reporter']) assert.ok(productFunction.includes(`'${action}'`), `Missing product API action: ${action}`);
assert.ok(productFunction.includes("reporter?.status !== 'approved'") && productFunction.includes('Only approved news reporters can submit stories for review.'), 'News submission must be gated on approved reporter status in the Edge Function.');
assert.ok(publicFeedFunction.includes('enrichCommunityPosts') && publicFeedFunction.includes('author_avatar_url') && publicFeedFunction.includes('memberFallback') && publicFeedFunction.includes("body.feed === 'community_post_feed'"), 'The community feed must enrich real author names and signed avatars without exposing raw member IDs.');
assert.ok(publicFeedFunction.includes('enrichCommunityDirectory') && publicFeedFunction.includes("body.feed === 'community_directory'") && publicFeedFunction.includes('community_memberships'), 'The community directory must enrich active member counts without adding a migration.');
assert.ok(productFunction.includes("'get_my_blocked_users'") && productFunction.includes("'report_profile'") && productFunction.includes('profile_report_submitted'), 'Product API must expose enriched blocked-member reads and an audited profile report action.');
assert.ok(app.includes("content.includes('reporter application')") && communityWorkspace.includes('news_reporter_verified') && communityWorkspace.includes('Apply to become a reporter') && communityWorkspace.includes('Your reporter application is waiting for review.'), 'News UI must show reporter application, pending and approved states and the Reporters group.');
assert.ok(newsReporterPanel.includes("!isAndroidDevice() && Capacitor.getPlatform() === 'web'") && newsReporterPanel.includes("roles.some(role => ['admin', 'editor'].includes(role))") && newsReporterPanel.includes('reviewNewsReporter'), 'Reporter review must be web-only administrator/editor MFA gated.');
assert.ok(databaseScript.includes('non-reporter cannot submit news') && databaseScript.includes('student account sees Student news') && deployScript.includes("name==='news_reporter_group'"), 'Database and deployment checks must cover the News Reporter group.');
assert.ok(denoTasks.includes('tests/browser-news-reporter.mjs') && androidCi.includes('tests/browser-news-reporter.mjs') && newsReporterBrowser.includes('Apply to become a reporter'), 'News Reporter browser coverage must run locally and in CI.');

// Commit B: social interactions, full-screen viewer, native in-feed ads and feed states.
const socialInteractionsMigration = await readFile(new URL('supabase/migrations/20261224040000_social_interactions_and_feed_ads.sql', root), 'utf8');
const feedAdsLib = await readFile(new URL('src/lib/feedAds.ts', root), 'utf8');
const sponsoredCard = await readFile(new URL('src/components/SponsoredFeedCard.tsx', root), 'utf8');
const feedAdsCss = await readFile(new URL('src/styles/feed-ads.css', root), 'utf8');
const viewerCss = await readFile(new URL('src/styles/photo-viewer.css', root), 'utf8');
const privatePhoto = await readFile(new URL('src/components/PrivatePhoto.tsx', root), 'utf8');
const socialInteractionsBrowser = await readFile(new URL('tests/browser-social-interactions.mjs', root), 'utf8');
assert.equal(migrationFiles.filter(f => f.endsWith('.sql')).length, 36, 'Migration count must stay in sync with the backend docs.');
for (const marker of [
  'create table public.social_post_saves', 'create table public.social_post_hides', 'create table public.social_author_mutes',
  'create table public.feed_ad_campaigns', 'create table public.ad_reduction_entitlements',
  "surfaces <@ array['discover','news','markets','sponsor']::text[]", "label in ('Sponsored','Promoted')",
  "check(tier in ('plus','premium'))", 'author_handle', 'edited_at', 'parent_id', "'social_comment'",
  'create policy verified_device_required on public.social_post_saves', 'create policy verified_device_required on public.feed_ad_campaigns',
  'revoke all on public.social_post_saves,public.social_post_hides,public.social_author_mutes,public.feed_ad_campaigns,public.ad_reduction_entitlements from public,anon,authenticated',
  'grant all on public.social_post_saves,public.social_post_hides,public.social_author_mutes,public.feed_ad_campaigns,public.ad_reduction_entitlements to service_role',
  'create or replace function public.set_social_post_save', 'create or replace function public.set_social_post_hide',
  'create or replace function public.set_social_author_mute', 'create or replace function public.update_social_post',
  'create or replace function public.delete_social_post', 'create or replace function public.read_feed_ads',
  'v_parent_author', "v_tier='premium' then v_every:=10;v_max:=0", "v_tier='plus' then v_every:=10;v_max:=1",
  "create or replace function public.create_social_comment(p_user_id uuid,p_post_id uuid,p_body text,p_parent_id uuid)",
]) assert.ok(socialInteractionsMigration.includes(marker), `Missing social interactions migration marker: ${marker}`);
for (const action of ['set_social_post_save','set_social_post_hide','set_social_author_mute','update_social_post','delete_social_post','get_feed_ads']) assert.ok(productFunction.includes(`'${action}'`), `Missing social interaction API action: ${action}`);
for (const marker of ['fetchFeedAds','normalizeFeedAdPolicy','FeedAdPolicy','FeedAdSurface','setSocialPostSave','setSocialPostHide','setSocialAuthorMute','updateSocialPost','deleteSocialPost','author_handle']) assert.ok(productService.includes(marker), `Missing social interaction client contract marker: ${marker}`);
assert.ok(feedAdsLib.includes('placeFeedAds') && feedAdsLib.includes('useFeedAds') && feedAdsLib.includes('never before the first post'), 'Feed ad placement rules must keep ads between organic items only.');
assert.ok(sponsoredCard.includes('Sponsored') && sponsoredCard.includes('Promoted') && sponsoredCard.includes('noopener noreferrer nofollow sponsored') && sponsoredCard.includes('sponsored-feed-label'), 'Sponsored cards must always be labelled and use safe external links.');
assert.ok(communityWorkspace.includes("useFeedAds('news'") && communityWorkspace.includes("useFeedAds('markets'") && communityWorkspace.includes('placeFeedAds(audienceNews, newsAds)') && communityWorkspace.includes('placeFeedAds(campaigns, marketAds)'), 'News and Earn browse lists must place native ads.');
assert.ok(communityWorkspace.includes("area === 'news' && !selectedNewsId") && communityWorkspace.includes("area === 'earn' && !selectedCampaignId"), 'Ad hooks must stay off while a news story or campaign detail is open.');
assert.ok(sponsorScreen.includes("useFeedAds('sponsor'") && sponsorScreen.includes('placeFeedAds(filteredShowcase, showcaseAds)') && sponsorScreen.includes("enabled: tab === 'showcase'"), 'The sponsor showcase must place ads only while the showcase tab is active.');
for (const cssName of [['feed-ads.css', feedAdsCss], ['photo-viewer.css', viewerCss], ['billing.css', billingStyles], ['early-access.css', earlyAccessStyles], ['official-welcome.css', await readFile(new URL('src/styles/official-welcome.css', root), 'utf8')]]) {
  assert.ok(cssName[1].includes('var(--') && !/#[0-9a-fA-F]{3,8}\b/.test(cssName[1]) && !/rgba\(/.test(cssName[1]), `${cssName[0]} must be token-driven without raw colors.`);
  assert.ok(!/(?:padding|gap|margin):[^;]*(?<![\d.])(?:[1-9]\d*(?:\.\d+)?(?:px|rem|em))/.test(cssName[1]), `${cssName[0]} must not use hardcoded spacing.`);
}
assert.ok(!socialComponent.includes('#d84b68'), 'Retired like color must be removed from social styles.');
assert.ok(privatePhoto.includes('photo-viewer') && privatePhoto.includes('Zoom in') && privatePhoto.includes('Zoom out') && privatePhoto.includes('Reset zoom') && privatePhoto.includes('SWIPE_DISMISS_PX'), 'The full-screen viewer must offer zoom controls and swipe dismissal.');
assert.ok(socialComponent.includes("You're offline. Check your connection.") && socialComponent.includes("Couldn't load posts. Try again.") && socialComponent.includes('No posts to show.') && socialComponent.includes('See more') && socialComponent.includes('Send report'), 'Social feed states and report copy must follow FEED_RULES and MICROCOPY_RULES.');
assert.ok(deployScript.includes('20261224040000') && deployScript.includes("'social_interactions_and_feed_ads'"), 'Deployment guards must cover the social interactions and feed ads migration.');
assert.ok(databaseScript.includes('read_feed_ads') && databaseScript.includes('blocked members cannot reply to each other') && databaseScript.includes('Premium tier shows no cards') && databaseScript.includes('browser cannot call the ad policy RPC'), 'Database tests must cover social interactions and feed ad policy.');
assert.ok(denoTasks.includes('tests/browser-social-interactions.mjs') && androidCi.includes('tests/browser-social-interactions.mjs') && socialInteractionsBrowser.includes('Sponsored') && socialInteractionsBrowser.includes('Replies') && socialInteractionsBrowser.includes("Couldn't like. Try again."), 'Social interactions browser coverage must run locally and in CI.');

// Official welcome post: idempotent seed, public-safe guest-readable feed, branded fallback and gated interactions.
const officialWelcomeMigration = await readFile(new URL('supabase/migrations/20261227010000_official_welcome_post.sql', root), 'utf8');
const officialWelcomeLib = await readFile(new URL('src/lib/officialWelcome.ts', root), 'utf8');
const officialWelcomeArt = await readFile(new URL('src/components/OfficialWelcomeArt.tsx', root), 'utf8');
for (const marker of [
  "'5f000000-0000-4000-8000-000000000001'", "'5f000000-0000-4000-8000-000000000002'",
  'official@projectsignal.app', 'project_signal_official',
  'on conflict (id) do update', 'on conflict (user_id,role) do nothing', 'on conflict (id) do update set body=excluded.body,status=excluded.status',
  "status='published'", 'media_id', 'null',
  'create or replace view public.official_welcome_feed with (security_barrier=true,security_invoker=true)',
  'liked_by_me', 'saved_by_me', 'author_handle',
  "p.author_id='5f000000-0000-4000-8000-000000000001'",
  'public.user_blocks', 'public.social_post_hides', 'public.social_author_mutes',
  'revoke all on public.official_welcome_feed from public,anon,authenticated;',
  'grant select on public.official_welcome_feed to service_role;',
  "when 'official_welcome_feed' then v_order:='created_at';",
  "if p_feed in ('community_post_feed','social_post_feed','social_following_post_feed','funded_campaign_feed') and p_user_id is null then raise exception 'sign_in_required' using errcode='42501'; end if;",
  'revoke all on function public.read_app_feed(text,uuid,integer) from public,anon,authenticated;',
  'grant execute on function public.read_app_feed(text,uuid,integer) to service_role;',
]) assert.ok(officialWelcomeMigration.includes(marker), `Missing official welcome migration marker: ${marker}`);
const officialGateStart = officialWelcomeMigration.indexOf("if p_feed in ('community_post_feed'");
assert.ok(officialGateStart > 0 && !officialWelcomeMigration.slice(officialGateStart, officialGateStart + 220).includes('official_welcome_feed'), 'The official welcome feed must never join the sign-in gate set.');
assert.ok(officialWelcomeLib.includes('OFFICIAL_AUTHOR_ID') && officialWelcomeLib.includes('OFFICIAL_WELCOME_POST_ID') && officialWelcomeLib.includes('!post.media_id') && officialWelcomeLib.includes('post.author_id === OFFICIAL_AUTHOR_ID'), 'Official post detection must require the fixed author, fixed post id and absent media.');
assert.ok(!officialWelcomeArt.includes('<img') && !officialWelcomeArt.includes('alt=') && officialWelcomeArt.includes('aria-hidden="true"') && officialWelcomeArt.includes("import '../styles/official-welcome.css'"), 'The official welcome fallback must render no image and no alt text so it can never show a broken image.');
assert.ok(socialComponent.includes('OfficialWelcomeArt') && socialComponent.includes('isOfficialWelcomePost') && socialComponent.includes('Sign in to like, reply, save or report.') && socialComponent.includes('fetchOfficialWelcomePosts') && socialComponent.includes('official-welcome-skeleton') && !socialComponent.includes('Sign in to see posts.'), 'Social must render the branded official preview for guests with loading/error/empty states and sign-in gating, without the retired guest copy.');
assert.ok(app.includes('home-welcome-card') && app.includes('Open in Social') && app.includes('onOpenWelcome') && app.includes('fetchOfficialWelcomePosts') && app.includes('Welcome post could not be loaded.'), 'Home must show the official welcome card with loading/error states and a working open-in-Social action.');
assert.ok(app.includes('?post=${encodeURIComponent(postId)}') && app.includes('window.location.search}#${screen}') && app.includes("new URLSearchParams(window.location.search).get('post')"), 'Shared ?post= deep links must survive routing, the mobile drawer history entry and Back navigation.');
assert.ok(feedService.includes("'official_welcome_feed'") && productService.includes('fetchOfficialWelcomePosts') && productService.includes("'official_welcome_feed'"), 'The official welcome feed must route through the public feed allowlists for guests and members.');
assert.ok(deployScript.includes("name==='official_welcome_post'") && deployScript.includes('20261227010000') && deployScript.includes('Official welcome post, public-safe feed view and service-only grants verified.'), 'Deployment guards must cover the official welcome post migration.');
assert.ok(databaseScript.includes('official welcome post') && databaseScript.includes('guests can read the official welcome feed without a session') && databaseScript.includes('browser cannot read the official welcome view directly') && databaseScript.includes('blocking the official author hides the official welcome post'), 'Database checks must cover official feed guest reads, browser revocation and member filters.');
assert.ok(socialInteractionsBrowser.includes('official-welcome-card') && socialInteractionsBrowser.includes('Project Goke Official'), 'Social interactions browser coverage must exercise the official welcome post.');

// Plan & Billing: server-backed entitlements with an honest pending payment state.
assert.ok(productFunction.includes("'get_billing_status'") && /from\('ad_reduction_entitlements'\)/.test(productFunction) && productFunction.includes(".eq('user_id', user.id)") && productFunction.includes("'Your plan could not be loaded.'"), 'Billing status must be read server-side from the signed-in user entitlement.');
for (const marker of ['BillingTier', 'BillingStatus', 'normalizeBillingStatus', 'fetchBillingStatus', "'get_billing_status'"]) assert.ok(productService.includes(marker), `Missing billing client contract marker: ${marker}`);
assert.ok(playBilling.includes('PlayBillingAdapter') && playBilling.includes('PLAY_STORE_SUBSCRIPTIONS_URL') && playBilling.includes('package=ng.projectgoke.app') && !playBilling.includes('package=ng.projectsignal.app') && /getPlayBillingAdapter\(\): PlayBillingAdapter \| null[\s\S]*return null;/.test(playBilling), 'Billing must stay in a pending state until a real Google Play adapter is configured.');
assert.ok(billingBrowser.includes('package=ng.projectgoke.app') && !billingBrowser.includes('package=ng.projectsignal.app'), 'Billing browser coverage must assert the updated Play Store package.');
assert.ok(!/localStorage\.setItem\([^)]*(purchase|entitlement|tier)/i.test(billingScreen) && !/mock|fake|simulate/i.test(billingScreen), 'Billing must never fake a purchase or local unlock.');
for (const marker of [
  'Payment setup in progress. Purchases are not active yet.', 'Your plan', 'Manage on Google Play', 'Restore purchases',
  'Monthly', 'Yearly', 'Basic', 'Plus', 'Premium', 'Current plan', 'Upgrade to Plus', 'Upgrade to Premium',
  'Switch via Play Store', 'Manage via Play Store', 'Price pending · monthly', 'Price pending · yearly',
  "Couldn't load your plan. Try again.", "You're offline. Showing your last saved plan.", 'signal:billing:status:v1',
  'billing-skeleton', 'billing-tier-card', 'billing-pending-banner', 'billing-offline-banner', 'billing-inline-error',
]) assert.ok(billingScreen.includes(marker), `Missing Billing UI marker: ${marker}`);
assert.ok(billingScreen.includes("import '../styles/billing.css'") && billingStyles.includes('.settings-plan-badge') && billingStyles.includes('var(--ux-mobile-safe-bottom, 0px)') && billingStyles.includes('prefers-reduced-motion') && billingStyles.includes('font-family: Manrope') && !/font-family[^;]*\bInter\b/i.test(billingStyles), 'Billing styles must be Manrope, token-driven, responsive and safe-area aware.');
assert.ok(accountSections.includes("import BillingScreen from './BillingScreen'") && accountSections.includes("billing: 'Plan & Billing'") && accountSections.includes("earlyAccess: 'Early Access'") && accountSections.includes("title: 'Plan & Billing'") && accountSections.includes("title: 'Early Access'") && accountSections.includes("badge={row.view === 'billing' && premiumPlan ? 'Premium' : undefined}") && accountSections.includes("fetchBillingStatus") && accountSections.includes("{view === 'billing' && <BillingScreen />}") && accountSections.includes("{view === 'earlyAccess' && <EarlyAccessPanel />}"), 'Settings must expose Plan & Billing and a dedicated Early Access entry whose Premium badge comes only from the server entitlement.');
assert.ok(denoTasks.includes('tests/browser-billing.mjs') && androidCi.includes('tests/browser-billing.mjs'), 'Billing browser coverage must run locally and in CI.');
for (const marker of ['Plan & Billing', 'Premium', 'Payment setup in progress. Purchases are not active yet.', 'Current plan', 'Upgrade to Plus', 'Upgrade to Premium', 'Price pending', 'Manage on Google Play', 'Restore purchases', 'Monthly', 'Yearly', 'get_billing_status', 'signal:billing:status:v1', "Couldn't load your plan. Try again.", 'Try again', '320', '1440']) assert.ok(billingBrowser.includes(marker), `Missing Billing browser coverage marker: ${marker}`);

// Early Access waitlist, invite redemption, server-side privileges and web-only admin actions.
for (const marker of [
  'create table public.waitlist_signups',
  'create table public.early_access_grants',
  'create table public.profile_badges',
  'create table public.user_early_access_privileges',
  "badge_key in ('early_supporter')",
  "privilege_type in ('early_supporter','priority_verification','plus_trial_days','boost_credit','combined')",
  'create policy verified_device_required on public.waitlist_signups',
  'create policy verified_device_required on public.early_access_grants',
  'create policy verified_device_required on public.profile_badges',
  'create policy verified_device_required on public.user_early_access_privileges',
  'revoke all on public.waitlist_signups,public.early_access_grants,public.profile_badges,public.user_early_access_privileges from public,anon,authenticated;',
  'create function public.join_waitlist(',
  'waitlist_consent_required',
  'already_on_waitlist',
  'create function public.redeem_early_access(p_invite_code text)',
  'invite_code_expired',
  'invite_email_mismatch',
  'invite_already_redeemed',
  'create function public.apply_early_access_for_current_user()',
  'create function public.get_my_early_access_status()',
  'create function public.admin_list_waitlist(',
  'create function public.admin_update_waitlist_status(',
  'create function public.admin_generate_early_access_grant(',
  'create function public.admin_generate_invite_codes(',
  'create function public.admin_list_early_access_grants(',
  'grant execute on function public.join_waitlist(text,text,text,text,text,text,boolean) to anon,authenticated,service_role;',
  'grant execute on function public.redeem_early_access(text) to authenticated,service_role;',
  'grant execute on function public.apply_early_access_for_current_user() to authenticated,service_role;',
  'grant execute on function public.get_my_early_access_status() to authenticated,service_role;',
  'grant execute on function public.admin_list_waitlist(uuid,text,integer) to service_role;',
  'earlySupporter',
]) assert.ok(earlyAccessMigration.includes(marker), `Missing Early Access database security marker: ${marker}`);
assert.ok(!/grant[^;]+on public\.(?:waitlist_signups|early_access_grants|profile_badges|user_early_access_privileges)[^;]*to\s+(?:anon|authenticated)/i.test(earlyAccessMigration), 'Early Access waitlist, grants, badges and privileges must never grant browser table access.');
assert.ok(!/revoke[^;]+admin_list_waitlist[^;]+from public,anon,authenticated;\s*grant[^;]+to\s+authenticated/i.test(earlyAccessMigration), 'Early Access admin RPCs must stay service-role only.');
assert.ok(productFunction.includes("'get_waitlist_signups'") && productFunction.includes("'update_waitlist_signup'") && productFunction.includes("'get_early_access_grants'") && productFunction.includes("'generate_early_access_grants'") && productFunction.includes("Administrator access with two-step verification is required to manage the waitlist.") && productFunction.includes('early_supporter: Boolean(badge)'), 'Product API must expose server-gated Early Access admin actions and the social Early Supporter badge.');
assert.ok(databaseScript.includes('waitlist accepts a normalized signup and returns joined') && databaseScript.includes('invite email mismatch is rejected') && databaseScript.includes('expired invite code cannot be redeemed') && databaseScript.includes('combined grant applies priority verification server-side') && databaseScript.includes('login auto-apply redeems a matching active email grant') && databaseScript.includes('browser cannot unlock the Early Supporter badge directly'), 'Database tests must cover waitlist, invite redemption, expiry, mismatch, server-side privileges and badge rendering.');
assert.ok(deployScript.includes("name==='early_access_waitlist'") && deployScript.includes('earlyAccessStateSql') && deployScript.includes('Early Access waitlist and grant tables stay service-role only'), 'Deployment guards must cover the Early Access waitlist migration and its browser-access restrictions.');

// Early Access client redemption, auto-apply, badge surfacing and web-only admin console.
for (const marker of [
  "redeem_early_access", "apply_early_access_for_current_user", "get_my_early_access_status",
  "p_invite_code", "invite_code_expired", "invite_email_mismatch", "invite_already_redeemed",
  "invite_code_unavailable", "invalid_invite_code", "unconfirmed",
  "INVITE_FAILURE_MESSAGE = \"That invite code didn't work. Check and try again.\"",
  "INVITE_SUCCESS_MESSAGE = 'Your Early Supporter perks are active.'",
  "Couldn't load your early access status. Check your connection and try again.",
  "Couldn't check your early access grants. Please try again.",
]) {
  assert.ok(earlyAccessApi.includes(marker), `Missing Early Access client marker: ${marker}`);
}
assert.ok(!/server|device|RPC|backend/i.test("That invite code didn't work. Check and try again. Your Early Supporter perks are active."), 'Visible Early Access copy must never expose technical words.');
assert.ok(earlyAccessApi.includes('p_invite_code') && earlyAccessApi.includes('p_invite_code: normalizeInviteCode(rawCode)'), 'Redemption must send the normalized invite code as p_invite_code.');
assert.ok(!/localStorage|sessionStorage|document\.cookie|isEarlySupporter\s*=\s*true\s*;/.test(earlyAccessApi), 'Early Access client must rely on server status and never unlock or persist privileges locally.');
assert.ok(earlyAccessPanel.includes('early-access-invite-code') && earlyAccessPanel.includes("Redeem code") && earlyAccessPanel.includes("Redeeming…") && earlyAccessPanel.includes("Check again") && earlyAccessPanel.includes("signal:early-access-updated") && earlyAccessPanel.includes("not a guaranteed paid product, payout, or investment") && earlyAccessPanel.includes("Perks are added automatically to your account once your invite code is redeemed.") && earlyAccessPanel.includes("You're offline. Connect to the internet to redeem an invite code.") && !earlyAccessPanel.includes("Try again") && !/localStorage|sessionStorage/.test(earlyAccessPanel), 'Early Access panel must redeem through the server, show honest perk copy and avoid local unlock or billing retry label clashes.');
assert.ok(earlySupporterBadge.includes('Early Supporter') && earlySupporterBadge.includes('data-early-supporter-badge') && earlySupporterBadge.includes("import '../styles/early-access.css'"), 'Early Supporter badge must be a shared rendered component.');
assert.ok(signUpScreen.includes('signup-invite-code') && signUpScreen.includes('Have an invite code? Optional') && signUpScreen.includes('later in Settings'), 'Signup must offer an optional non-blocking invite code field.');
assert.ok(authAccess.includes('auth-invite-code') && authAccess.includes('Invite code (optional)') && authAccess.includes('redeemEarlyAccess(code, client)') && authAccess.includes('Account ready.') && authAccess.includes('INVITE_FAILURE_MESSAGE') && authAccess.includes('INVITE_SUCCESS_MESSAGE') && authAccess.includes("setInviteCode('')") && authAccess.indexOf('redeemEarlyAccess(code, client)') < authAccess.indexOf('await adopt(session)'), 'Onboarding must redeem an optional invite code before session adoption without blocking account setup and show only human invite copy.');
assert.ok(app.includes('applyEarlyAccessForCurrentUser') && app.includes("window.dispatchEvent(new CustomEvent('signal:toast'") && app.includes('INVITE_SUCCESS_MESSAGE') && app.includes("window.addEventListener('signal:toast'") && app.includes('.catch(() => {});'), 'Login must best-effort auto-apply matching email grants and show a server-confirmed toast.');
assert.ok(accountSections.includes("import EarlyAccessPanel from './EarlyAccessPanel'") && accountSections.includes("{view === 'earlyAccess' && <EarlyAccessPanel />}") && !billingScreen.includes('EarlyAccessPanel') && !billingScreen.includes('Redeem an invite code'), 'Early Access must live on its own Settings sub-page while Plan & Billing stays focused on plans.');
assert.ok(earlyAccessPanel.includes('GOKE-XXXXXXXX') && signUpScreen.includes('GOKE-XXXXXXXX') && authAccess.includes('GOKE-XXXXXXXX') && !earlyAccessPanel.includes('SIGNAL-XXXXXXXX') && !signUpScreen.includes('SIGNAL-XXXXXXXX') && !authAccess.includes('SIGNAL-XXXXXXXX'), 'Invite code placeholders must use the Project Goke prefix.');
assert.ok(profileEditor.includes("import EarlySupporterBadge from './EarlySupporterBadge'") && profileEditor.includes('profile-editor-badge-row') && profileEditor.includes('Saved to your account.') && profileEditor.includes("window.addEventListener('signal:early-access-updated'") && profileEditor.includes('details?.earlySupporter ?? false'), 'Profile editing must surface the server badge and preserve it across saves.');
assert.ok(profileApi.includes('earlySupporter: boolean') && profileApi.includes('fallbackEarlySupporter') && profileApi.includes('normalizeProfileDetails'), 'Profile API must preserve the server Early Supporter flag across omitted save responses.');
assert.ok(socialComponent.includes("import EarlySupporterBadge from './EarlySupporterBadge'") && socialComponent.includes('profile.early_supporter===true&&<EarlySupporterBadge compact/>') && productService.includes('early_supporter?:boolean'), 'Social profiles must render the compact Early Supporter badge only from server data.');
assert.ok(socialComponent.includes('memberSince(profile.created_at)') && socialComponent.includes('Profile options') && socialComponent.includes('Report profile') && socialComponent.includes('social-profile-actions') && socialBusinessBrowser.includes('Profile header must not overlap'), 'The social profile header must stack cleanly, show a clean member-since date and keep Block/Report in a compact menu with browser overlap coverage.');
assert.ok(socialStyles.includes('.social-post-actions button{color:var(--ink);font-weight:750;opacity:1}') && socialStyles.includes('.social-profile-card .social-profile-main{display:grid'), 'Social post actions must stay readable with existing tokens and the profile header must use a non-overlapping grid.');
assert.ok(adminConsole.includes("import EarlyAccessAdminPanel from './EarlyAccessAdminPanel'") && adminConsole.includes('<EarlyAccessAdminPanel roles={roles} aal={aal}/>'), 'Admin console must mount Early Access administration.');
assert.ok(earlyAccessAdminPanel.includes('!isAndroidDevice() && Capacitor.getPlatform() === \'web\'') && earlyAccessAdminPanel.includes("aal === 'aal2' && roles.includes('admin')") && earlyAccessAdminPanel.includes('Export waitlist CSV') && earlyAccessAdminPanel.includes('signal-early-access-waitlist.csv') && earlyAccessAdminPanel.includes('Generate invite code') && earlyAccessAdminPanel.includes('Generating…') && earlyAccessAdminPanel.includes('never in the mobile app') && !/localStorage|sessionStorage/.test(earlyAccessAdminPanel), 'Early Access admin tools must be web-only, admin+AAL2 gated and never present in the APK.');
for (const marker of ['get_waitlist_signups', 'update_waitlist_signup', 'get_early_access_grants', 'generate_early_access_grants', 'buildWaitlistCsv', 'spreadsheetSafe', 'Generate between 1 and 50 invite codes.', 'Enter a valid email address.', 'We could not confirm the generated invite codes. Please try again.']) assert.ok(earlyAccessAdminApi.includes(marker), `Missing Early Access admin API marker: ${marker}`);
const adminStyles = await readFile(new URL('web/admin/src/styles/early-access.css', root), 'utf8');
assert.ok(adminStyles.includes('.early-admin') && adminStyles.includes('var(--ux-mobile-safe-bottom, 0px)'), 'The web admin panel must retain safe-area padding.');
for (const css of [earlyAccessStyles, adminStyles]) assert.ok(css.includes('Manrope') && css.includes('prefers-reduced-motion') && !/font-family[^;]*\bInter\b/i.test(css), 'Early Access styles must use Manrope and respect reduced motion.');
assert.ok(!earlyAccessBrowser.includes("--single-process") && earlyAccessBrowser.includes('runSignupSuccessFlow') && earlyAccessBrowser.includes('runLoginAutoApplyFlow') && earlyAccessBrowser.includes('runBillingPanelFlow') && earlyAccessBrowser.includes('runProfileBadgeFlow') && earlyAccessBrowser.includes('runSocialBadgeFlow') && earlyAccessBrowser.includes('runAdminConsoleFlow') && earlyAccessBrowser.includes('runNonAdminStaffFlow'), 'Early Access browser coverage must exercise signup, login auto-apply, billing panel, badges and web-only admin flows.');
assert.ok(denoTasks.includes('"test:early-access"') && denoTasks.includes('tests/browser-early-access.mjs') && androidCi.includes('tests/browser-early-access.mjs'), 'Early Access unit and browser tests must run locally and in CI.');
assert.ok(earlyAccessTest.includes('redeemEarlyAccess') && earlyAccessTest.includes('applyEarlyAccessForCurrentUser') && earlyAccessTest.includes('invite_code_expired') && earlyAccessTest.includes('invite_email_mismatch'), 'Early Access unit tests must cover redemption, expiry, mismatch and auto-apply.');

// Early Access public landing page, waitlist form and legal destinations.
const landingHtml = await readFile(new URL('web/landing/index.html', root), 'utf8');
const landingApp = await readFile(new URL('web/landing/src/App.tsx', root), 'utf8');
const landingMain = await readFile(new URL('web/landing/src/main.tsx', root), 'utf8');
const landingCss = await readFile(new URL('web/landing/src/styles/landing.css', root), 'utf8');
const landingClient = await readFile(new URL('web/landing/src/waitlistClient.ts', root), 'utf8');
const landingForm = await readFile(new URL('web/landing/src/components/WaitlistForm.tsx', root), 'utf8');
const landingMockups = await readFile(new URL('web/landing/src/components/Mockups.tsx', root), 'utf8');
const landingBrand = await readFile(new URL('web/landing/src/components/Brand.tsx', root), 'utf8');
const landingDevice = await readFile(new URL('web/landing/src/components/DeviceFrame.tsx', root), 'utf8');
const landingLegalCss = await readFile(new URL('web/landing/public/legal/legal.css', root), 'utf8');
const landingPrivacy = await readFile(new URL('web/landing/public/legal/privacy.html', root), 'utf8');
const landingTerms = await readFile(new URL('web/landing/public/legal/terms.html', root), 'utf8');
const landingContact = await readFile(new URL('web/landing/public/legal/contact.html', root), 'utf8');
const landingReadme = await readFile(new URL('web/landing/public/screenshots/README.md', root), 'utf8');
const landingVite = await readFile(new URL('vite.landing.config.ts', root), 'utf8');
const landingTsconfig = await readFile(new URL('tsconfig.landing.json', root), 'utf8');
const landingTest = await readFile(new URL('scripts/test-landing.mjs', root), 'utf8');
const landingBrowser = await readFile(new URL('tests/browser-landing.mjs', root), 'utf8');
const capacitorSource = await readFile(new URL('capacitor.config.ts', root), 'utf8');
const gitignoreSource = await readFile(new URL('.gitignore', root), 'utf8');
const gitlabCi = await readFile(new URL('.gitlab-ci.yml', root), 'utf8');

assert.ok(androidCi.includes('name: project-goke-android-${{ github.run_number }}') && !androidCi.includes('project-signal-android') && gitlabCi.includes('project-goke-verification:') && !gitlabCi.includes('project-signal-verification'), 'CI artifact and job names must use Project Goke names.');
assert.ok(landingHtml.includes('<div id="landing-root"></div>') && landingHtml.includes('src="./src/main.tsx"') && landingHtml.includes('href="#main-content"') && landingHtml.includes('href="./signal.svg"') && landingHtml.includes('<noscript>'), 'The landing page HTML must be a separate accessible entry with root, script, skip link, favicon and noscript fallback.');
assert.ok(landingMain.includes("import './styles/landing.css'") && landingMain.includes("document.getElementById('landing-root')"), 'The landing entry must mount into its own root and stylesheet.');
assert.ok(landingVite.includes("root: 'web/landing'") && landingVite.includes("base: './'") && landingVite.includes("envDir: '../..'") && landingVite.includes("outDir: '../../dist-landing'"), 'The landing page must use its own Vite config and dist-landing output.');
assert.ok(capacitorSource.includes("webDir: 'dist'") && !capacitorSource.includes('dist-landing') && !capacitorSource.includes('web/landing'), 'Capacitor must stay pointed at dist so the landing page is never bundled into the APK.');
assert.ok(landingTsconfig.includes('"web/landing/src"') && landingTsconfig.includes('"strict": true'), 'The landing page must have its own strict TypeScript config.');
assert.ok(landingBrand.includes('brand-mark-bar') && landingBrand.includes('brand-mark-dot') && landingDevice.includes('data-mockup') && landingDevice.includes('figcaption'), 'Brand mark and device-frame mockup components must render the logo and captions.');
assert.ok(landingHtml.includes('Project Goke') && !landingHtml.includes('Project Signal') && landingBrand.includes('Project <strong>Goke</strong>') && landingMockups.includes('Project <strong>Goke</strong>') && landingMockups.includes('Project Goke') && landingForm.includes('Project Goke early access') && landingLegalPagesOk(landingPrivacy, landingTerms, landingContact), 'The landing page, brand lockup, mockups, waitlist consent and legal pages must use the Project Goke brand.');
function landingLegalPagesOk(...pages) {
  return pages.every((page) => page.includes('Project Goke') && !page.includes('Project Signal') && page.includes('Project Goke · Proudly Nigerian, Built for Africa'));
}
assert.ok(landingApp.includes(brandMotto) && landingApp.includes(brandAim) && landingApp.includes(brandMeaning) && landingApp.includes('id="about"') && landingApp.includes('className="section mission"') && landingApp.includes('className="mission-card"') && landingCss.includes('.mission-grid') && landingCss.includes('.mission-card') && landingCss.includes('.mission-meaning') && landingCss.includes('.mission-aim'), 'The landing page must render a bounded, token-styled About section with the exact Project Goke motto, aim and Yoruba name meaning.');
assert.ok(landingApp.indexOf('id="about"') > landingApp.indexOf('className="hero"') && landingApp.indexOf('id="about"') < landingApp.indexOf('id="features"'), 'The landing mission section must sit between the hero and features sections.');
assert.ok(landingPrivacy.includes(brandMeaning), 'The landing privacy summary must include the exact Project Goke name meaning.');
for (const [name, source] of [['landing app', landingApp], ['landing brand', landingBrand], ['landing mockups', landingMockups], ['landing form', landingForm], ['landing privacy', landingPrivacy], ['landing terms', landingTerms], ['landing contact', landingContact]]) assert.ok(!source.includes('Project Signal'), `${name} must not show the retired Project Signal brand.`);

for (const source of [landingApp, landingMockups, landingForm, landingPrivacy, landingTerms, landingContact]) assert.doesNotMatch(source.replaceAll('device-width', ''), /\b(?:servers?|devices?|backend|RPC|entitlements?)\b/i);
for (const source of [landingApp, landingTerms, earlyAccessPanel]) assert.ok(source.includes('When you join with an invite code, your account can receive an Early Supporter thank-you package: Early Supporter badge on your profile, Priority verification, Optional Plus trial days, Limited boost credits. These are thank-you extras—not a guaranteed paid product, payout, or investment. Perks are added automatically to your account once your invite code is redeemed.'));
const landingSections = ['className="site-header"', 'className="hero"', 'id="features"', 'id="how-it-works"', 'id="trust"', 'className="section roles"', 'id="waitlist"', 'className="site-footer"'].map((marker) => landingApp.indexOf(marker));
assert.ok(landingSections.every((index) => index > 0) && landingSections.every((index, position) => position === 0 || index > landingSections[position - 1]), 'Landing sections must appear in the required order: nav, hero, features, how it works, trust, roles, waitlist, footer.');
assert.ok(landingApp.indexOf('id="sponsor"') > landingApp.indexOf('id="features"') && landingApp.indexOf('id="sponsor"') < landingApp.indexOf('id="how-it-works"'), 'The Sponsor Portal feature block must sit inside the features section.');
for (const marker of [
  'Features', 'How it works', 'Trust', 'Sponsor', 'Join the waitlist',
  'Built for Nigeria and Africa', 'Join the early access waitlist', 'See how it works',
  'Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000',
  'student and regular news', 'Only verified reporters', 'photo viewer', 'consent-gated chat',
  'Recruiters and company owners', 'Companies, churches, mosques, traditional rulers and Obas, and international sponsors',
  'Paid surveys', 'learn-to-earn', 'non-custodial wallet', 'Flexible third-party variable APY', 'No guaranteed returns',
  'Basic is free', 'Plus and Premium are optional', 'Choose your role', 'Get verified', 'Connect and join in', 'Earn, promote or sponsor',
  'Built for trust and safety', 'Private verification evidence', 'Consent-gated contact', 'City or area only',
  'Organised communities', 'Screenshot protection toggle', 'Private account reviews',
  'Students', 'Providers', 'Reporters', 'Sponsors', 'Early Supporter badge', 'Priority verification',
  'Optional Plus trial days', 'Limited boost credits', 'not a guaranteed paid product, payout, or investment',
  'Perks are added automatically to your account once your invite code is redeemed.', 'Proudly Nigerian, Built for Africa',
]) assert.ok(landingApp.includes(marker), `Missing landing page content marker: ${marker}`);
for (const marker of ['Barbers', 'Hairdressers', 'Wig sellers', 'Phone repair', 'Plumbers', 'Electricians', 'Vulcanizers', 'Dispatch riders', 'Gadgets & electronics', 'hairdresser and a pedicurist', 'Frontend developer', 'Mobile developer', 'Reporters group', 'Flexible third-party variable APY', 'No guaranteed returns', 'Non-custodial wallet']) {
  assert.ok(landingMockups.includes(marker), `Missing landing mockup content marker: ${marker}`);
}

const landingScreens = ['splash', 'home', 'services-markets', 'social-feed', 'communities', 'student-community', 'career-linkup', 'news', 'sponsor-portal', 'earn-crypto', 'settings-notifications', 'edit-profile', 'billing'];
assert.equal((landingMockups.match(/export function \w+Mockup\(/g) || []).length, 13, 'All thirteen landing mockups must be code-rendered components.');
for (const screen of landingScreens) {
  assert.ok(landingReadme.includes(`\`${screen}.png\``), `Screenshot manifest must list ${screen}.png.`);
  assert.ok(landingApp.includes(`name="${screen}"`), `Landing page must render the ${screen} mockup.`);
}
assert.ok(landingDevice.includes('device--') && !landingApp.includes('<img') && !landingMockups.includes('<img') && !landingForm.includes('<img'), 'Landing previews must be code-rendered mockups rather than remote or stock images.');

assert.ok(landingApp.includes('./legal/privacy.html') && landingApp.includes('./legal/terms.html') && landingApp.includes('./legal/contact.html'), 'Footer legal links must point to real bundled pages.');
for (const [name, legalPage] of [['privacy', landingPrivacy], ['terms', landingTerms], ['contact', landingContact]]) {
  assert.ok(legalPage.includes('../index.html') && legalPage.includes('./legal.css') && legalPage.includes('../signal.svg'), `${name}.html must link back to the landing page, stylesheet and local brand asset.`);
  assert.ok(!/mailto:/i.test(legalPage) && !/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(legalPage), `${name}.html must not invent a contact email address.`);
  assert.ok(legalPage.includes('development-stage') || legalPage.includes('Development-stage'), `${name}.html must clearly describe itself as a development-stage summary.`);
}
assert.ok(landingContact.includes('https://github.com/DorisTech-alt/project-signal-/issues') && landingContact.includes('rel="noopener noreferrer"'), 'The contact page must link to the verified public issue tracker.');

for (const marker of [
  'id="waitlist-email"', 'id="waitlist-name"', 'id="waitlist-role"', 'id="waitlist-state"', 'id="waitlist-country"',
  'id="waitlist-referral"', 'id="waitlist-consent"', 'type="email"', 'required', 'autoComplete="email"',
  'Joining the waitlist…', 'You&apos;re on the waitlist. We&apos;ll send your early access invite soon.',
  'already on the early access waitlist', 'Use a different email', 'waitlist-field-error', 'waitlist-offline',
  'waitlist-success', 'waitlist-duplicate', 'disabled={sending}',
]) assert.ok(landingForm.includes(marker), `Missing waitlist form marker: ${marker}`);
for (const marker of [
  "'join_waitlist'", 'p_email', 'p_name', 'p_role_intent', 'p_state', 'p_country', 'p_referral_code', 'p_consent',
  "status: 'joined' | 'already_on_waitlist'", 'waitlist_consent_required', 'invalid_waitlist_email', 'invalid_waitlist_name',
  'invalid_waitlist_role', 'invalid_waitlist_state', 'invalid_waitlist_country', 'invalid_waitlist_referral',
  "You're offline. Check your connection and try again.", "We couldn't add you to the waitlist. Try again.",
  'Provider/Business', 'Sponsor/Benefactor', 'News Reporter', 'already_on_waitlist',
  "country: 'NG'", 'persistSession: false', 'backendConfig',
]) assert.ok(landingClient.includes(marker), `Missing waitlist client marker: ${marker}`);
assert.ok(!landingClient.includes('admin_list_waitlist') && !landingClient.includes('admin_generate') && !landingClient.includes('redeem_early_access') && !landingClient.includes('service_role') && !landingForm.includes('admin'), 'The public landing page must never expose admin waitlist tools or redemption mutation paths.');
assert.ok(!landingApp.includes('admin_list_waitlist') && !landingApp.includes('localStorage') && !landingApp.includes('document.cookie'), 'The landing page must not unlock privileges locally or include admin tools.');

function stripRootTokens(css) {
  const start = css.indexOf(':root');
  assert.ok(start >= 0, 'Stylesheet must declare design tokens in :root.');
  const end = css.indexOf('}', start);
  assert.ok(end > start, 'Stylesheet :root token block must be closed.');
  return css.slice(0, start) + css.slice(end + 1);
}
for (const [name, css] of [['landing.css', landingCss], ['legal.css', landingLegalCss]]) {
  const outsideTokens = stripRootTokens(css);
  assert.ok(css.includes('var(--') && css.includes("font-family: 'Manrope'") && !/font-family[^;]*\bInter\b/i.test(css), `${name} must use Manrope and design tokens.`);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(outsideTokens) && !/rgba\(/.test(outsideTokens), `${name} must not use raw hex or rgba colors outside :root tokens.`);
  assert.ok(!/(?:padding|gap|margin):[^;]*(?<![\d.])(?:[1-9]\d*(?:\.\d+)?(?:px|rem|em))/.test(css), `${name} must not use hardcoded spacing.`);
  assert.ok(!/https?:\/\//i.test(css), `${name} must not load external styles or fonts.`);
}
assert.ok(landingCss.includes('--u:') && landingCss.includes('--max: 1160px') && landingCss.includes('grid-template-columns') && landingCss.includes('@media (max-width: 900px)'), 'Landing styles must use the shared spacing scale, max-width token and mobile-first responsive grid.');
assert.ok(landingCss.includes('prefers-reduced-motion: reduce') && landingCss.includes('reveal-ready [data-reveal]') && landingCss.includes('animation-duration: 0.01ms !important'), 'Landing scroll reveal must respect prefers-reduced-motion.');
assert.ok(!/font-family[^;]*\bInter\b/i.test(landingLegalCss) && !/fonts\.googleapis|fonts\.gstatic|cdn\./i.test(landingHtml + landingCss + landingLegalCss + landingPrivacy), 'The landing page must self-host Manrope and avoid external font CDNs.');

assert.ok(denoTasks.includes('"check:landing"') && denoTasks.includes('"build:landing"') && denoTasks.includes('"test:landing"') && denoTasks.includes('tests/browser-landing.mjs'), 'Landing check, build, unit and browser test tasks must be wired into deno.json.');
assert.ok(androidCi.includes('deno task build:landing') && androidCi.includes('tests/browser-landing.mjs'), 'CI must build and browser-test the landing page.');
assert.ok(gitlabCi.includes('deno task build:landing'), 'GitLab CI must build the landing page before browser tests.');
assert.ok(gitignoreSource.includes('dist-landing/'), 'The landing build output must be ignored by git.');
for (const marker of ['Built for Nigeria and Africa', 'Goke Enterprises sponsored 30 textbooks for LASU students · Worth ₦70,000', "You're on the waitlist. We'll send your early access invite soon.", 'already_on_waitlist', 'invalid_waitlist_email', 'Offline submissions must not send an RPC.', 'reducedMotion', '320', '1440', '[data-mockup]', '/legal/privacy.html', 'Our name and mission', 'Project Goke takes its name from the Yoruba word Gòkè / Gọ́kẹ́', 'Awaken. Arise. Impact.', 'Privacy summary must show the Project Goke name meaning.']) {
  assert.ok(landingBrowser.includes(marker), `Missing landing browser coverage marker: ${marker}`);
}
assert.ok(landingTest.includes('joinEarlyAccessWaitlist') && landingTest.includes('waitlist_consent_required') && landingTest.includes('already_on_waitlist'), 'The landing test must cover waitlist validation, submission, duplicate and error mapping.');

const offlineCacheSource = await readFile(new URL('src/lib/offlineCache.ts', root), 'utf8');
const offlineSyncBrowser = await readFile(new URL('tests/browser-offline-sync.mjs', root), 'utf8');
for (const marker of ['project-signal-offline', 'MESSAGE_CACHE_LIMIT = 250', 'GROUP_POST_CACHE_LIMIT = 100', 'SEARCH_CACHE_TTL_MS', 'clearUserCache', 'clearAllOfflineCache', 'getSyncMeta', 'patchSyncMeta', 'mergeNewestFirst']) assert.ok(offlineCacheSource.includes(marker), `Missing offline cache contract marker: ${marker}`);
for (const marker of ['cacheList', 'getSyncMeta', 'patchSyncMeta', 'updatedAfter', 'afterId', 'MESSAGE_CACHE_LIMIT', 'MESSAGE_PAGE_SIZE']) assert.ok(messagingPanelSource.includes(marker), `Messages must use cache-first hydration, delta sync and local-first history: ${marker}`);
for (const marker of ['hydrateCommunitiesCache', 'syncCommunitiesDelta', 'communityId', 'afterId', 'GROUP_POST_CACHE_LIMIT', 'cg-offline']) assert.ok(communityWorkspace.includes(marker), `Communities must use cache-first hydration, per-group delta sync and offline UX: ${marker}`);
assert.ok(messagingFunction.includes('updatedAfter') && publicFeedFunction.includes("body.after") && feedService.includes('AppFeedOptions') && productService.includes('CommunityPostQuery'), 'Backend and client feeds must support cursor-based delta sync.');
assert.ok(app.includes('clearAllOfflineCache') && app.includes('clearUserCache') && communityWorkspace.includes('offlineCache') && offlineCacheSource.includes("'search'"), 'Offline cache cleanup and search scopes must be wired.');
assert.ok(denoTasks.includes('tests/browser-offline-sync.mjs') && androidCi.includes('tests/browser-offline-sync.mjs') && offlineSyncBrowser.includes("You're offline. Showing saved messages.") && offlineSyncBrowser.includes('Fresh delta group post') && offlineSyncBrowser.includes('Fresh delta chat message'), 'Offline cache and delta sync browser coverage must run locally and in CI.');

// Phase 2: member search — privacy, blocking, badges, and Social/Messages integration.
const userSearchMigration = await readFile(new URL('supabase/migrations/20261230010000_user_search.sql', root), 'utf8');
const userSearchComponent = await readFile(new URL('src/components/UserSearch.tsx', root), 'utf8');
const userSearchStyles = await readFile(new URL('src/styles/user-search.css', root), 'utf8');
const userSearchBrowser = await readFile(new URL('tests/browser-user-search.mjs', root), 'utf8');
const messagingStyles = await readFile(new URL('src/styles/messaging.css', root), 'utf8');
for (const marker of [
  'create or replace function public.search_users(p_query text, p_limit integer default 20)',
  "when 'product:search_users' then v_capacity:=120;v_period:=60;",
  'search_rate_limited',
  'invalid_search_query',
  'sign_in_required',
  'account_unavailable',
  'like v_pattern escape',
  'p.id<>v_caller',
  'u.deleted_at is null',
  'u.banned_until<=now()',
  'u.email_confirmed_at is not null',
  'coalesce(u.is_anonymous,false)',
  'account_restrictions',
  'user_blocks',
  "p.visibility->>'city' in ('public','community')",
  "p.visibility->>'photo' in ('public','community')",
  "b.badge_key='early_supporter'",
  'student_verification_status',
  'adult_verified_at',
  'revoke all on function public.search_users(text,integer) from public,anon,authenticated;',
  'grant execute on function public.search_users(text,integer) to authenticated,service_role;',
]) assert.ok(userSearchMigration.includes(marker), `Missing member search migration marker: ${marker}`);
assert.ok(!/'avatar_url',p\.avatar_url|'photo_object_path',p\.photo_object_path/.test(userSearchMigration), 'The search RPC must never return raw avatar storage paths.');
const projectGokeMigration = await readFile(new URL('supabase/migrations/20261231010000_project_goke_brand.sql', root), 'utf8');
for (const marker of [
  "display_name='Project Goke Official'",
  "bio='Welcome to Project Goke.",
  "set body='Welcome to Project Goke!",
  "where id='5f000000-0000-4000-8000-000000000002'",
  "where slug='signal-service-community'",
  "description='A shared place",
  'create view public.social_post_feed',
  "'Project Goke member'",
  'create view public.social_following_post_feed',
  "'Project Goke Official'",
  'create view public.official_welcome_feed',
  'revoke all on public.social_post_feed from public,anon,authenticated;',
  'grant select on public.social_post_feed to service_role;',
  'revoke all on public.social_following_post_feed from public,anon,authenticated;',
  'grant select on public.social_following_post_feed to service_role;',
  'revoke all on public.official_welcome_feed from public,anon,authenticated;',
  'grant select on public.official_welcome_feed to service_role;',
]) assert.ok(projectGokeMigration.includes(marker), `Missing Project Goke brand migration marker: ${marker}`);
assert.ok(!projectGokeMigration.includes('project_signal_official') && !projectGokeMigration.includes('official@projectsignal.app'), 'The Project Goke migration must leave the fixed username and auth email untouched.');
assert.ok(deployScript.includes("name==='project_goke_brand'") && deployScript.includes('20261231010000') && deployScript.includes('Project Goke brand copy, official profile, welcome post, shared community and feed views verified.'), 'Deployment guards must cover the Project Goke brand migration and its view grants.');
assert.ok(productFunction.includes('caller: scopedCaller') && productFunction.includes("'search_users'") && productFunction.includes("scopedCaller.rpc('search_users'") && productFunction.includes("action === 'search_users'") && productFunction.includes("'product:search_users'") && productFunction.includes('Search is unavailable for this account.') && productFunction.includes('Enter at least 2 characters to search.'), 'The product API must expose a validated, rate-limited, JWT-scoped search_users action.');
for (const marker of ['searchUsers', 'UserSearchResult', "'search_users'", "payload.action !== 'search_users'"]) assert.ok(productService.includes(marker), `Missing member search client contract marker: ${marker}`);
for (const marker of ['Search people by name or @username', 'No users found', 'SEARCH_DEBOUNCE_MS = 300', 'MIN_QUERY_LENGTH = 2', 'request_chat', 'set_user_follow', 'searchUsers', 'Showing saved results', 'View profile', 'Following', 'Message', 'Sign in to search for members.', "thread.status === 'accepted'", 'onOpenThread']) assert.ok(userSearchComponent.includes(marker), `Missing member search UI marker: ${marker}`);
assert.ok(socialComponent.includes("import UserSearch from './UserSearch'") && socialComponent.includes('onOpenProfile') && socialComponent.includes('Search Social') && socialComponent.includes('openSearch') && socialComponent.includes('social-search-page') && socialComponent.includes('role="tablist"') && socialComponent.includes('People') && socialComponent.includes('Posts') && socialComponent.includes('Communities') && socialComponent.includes('No results for') && socialComponent.includes('autoFocus') && socialComponent.includes('View post') && socialComponent.includes('View community') && socialComponent.includes('socialSearch:true'), 'Social must open a dedicated search page with auto-focused back-arrow input, People/Posts/Communities filters, search states and profile/community destinations.');
assert.ok(messagingPanelSource.includes("import UserSearch from './UserSearch'") && messagingPanelSource.includes('Find people') && messagingPanelSource.includes('role="tablist"') && messagingPanelSource.includes('Chats') && messagingPanelSource.includes('Groups') && messagingPanelSource.includes('Private conversations') && messagingPanelSource.includes('Requests') && messagingPanelSource.includes('Association chats') && messagingPanelSource.includes('mp-thread-active') && !messagingPanelSource.includes('Refresh messages') && !messagingPanelSource.includes('mp-start-chat') && !messagingPanelSource.includes('account-share-id') && !messagingPanelSource.includes('Member account ID') && !messagingPanelSource.includes('Your account ID'), 'Messages must split into Chats, Groups and Find people tabs, remove the permanent Refresh messages button and never show the raw account ID.');
assert.ok(messagingPanelSource.includes('Not sent') && messagingPanelSource.includes('mp-failed-separator') && messagingPanelSource.includes('Retry') && messagingStyles.includes('.mp-failed-separator'), 'Failed messages must keep the Not sent · Retry affordance.');
assert.ok(messagingStyles.includes('.mp-inbox-toolbar .mp-tabs') && messagingStyles.includes('.mp-tab-panel') && messagingStyles.includes('.main-content:has(.messaging-panel.mp-thread-active)') && messagingStyles.includes('height:calc(100dvh - var(--ux-mobile-topbar-offset) - var(--ux-mobile-bottom-offset))') && messagingStyles.includes('.messaging-panel.messaging-panel.mp-thread-active .chat-stream'), 'Messages tabs and the full-height native thread must be token-driven layout rules.');
assert.ok(messagingBrowser.includes('Find people') && messagingBrowser.includes('Groups tab becomes active') && messagingBrowser.includes('Full-height native thread fills the space between app bars') && messagingBrowser.includes('Open conversations do not show a permanent Refresh messages button') && messagingBrowser.includes('Not sent · Retry'), 'Messaging browser coverage must verify the tab split, removed thread refresh button, failed send affordance and full-height native thread.');
assert.ok(messagingPanelSource.includes('Block member') && messagingPanelSource.includes('mp-photo-preview') && messagingPanelSource.includes('mp-spinner') && !messagingPanelSource.includes('Preparing photo') && !messagingPanelSource.includes('Latest messages') && messagingStyles.includes('.mp-spinner') && messagingStyles.includes('.mp-photo-preview'), 'Chat menus must label Block member, threads must avoid tab clutter and photo preparation must use an inline spinner and preview instead of raw preparing copy.');
assert.ok(userSearchStyles.includes('var(--') && !/#[0-9a-fA-F]{3,8}\b/.test(userSearchStyles) && !/rgba\(/.test(userSearchStyles) && !/(?:padding|gap|margin):[^;]*(?<![\d.])(?:[1-9]\d*(?:\.\d+)?(?:px|rem|em))/.test(userSearchStyles), 'Member search styles must be token-driven without raw colors or hardcoded spacing.');
assert.ok(!messagingStyles.includes('mp-start-chat') && !messagingStyles.includes('mp-request-form') && !messagingStyles.includes('mp-share-id') && !messagingStyles.includes('account-share-id'), 'Obsolete raw-ID messaging styles must be removed.');
assert.ok(!stylesCss.includes('account-share-id'), 'The obsolete account-share-id style must be removed from the global stylesheet.');
assert.ok(deployScript.includes("name==='user_search'") && deployScript.includes('20261230010000') && deployScript.includes('search_users(text,integer)') && deployScript.includes('User search RPC is granted to authenticated and service-role only'), 'Deployment guards must cover the member search migration and its grants.');
assert.ok((app.match(/onOpenProfile=\{userId => \{ setSocialTarget/g) || []).length >= 2, 'Both Messages and Social must wire onOpenProfile to the social profile target.');
assert.ok(denoTasks.includes('tests/browser-user-search.mjs') && androidCi.includes('tests/browser-user-search.mjs') && userSearchBrowser.includes('https://localhost/#account') && userSearchBrowser.includes('Search people by name or @username') && userSearchBrowser.includes('requestStatus = \'accepted\'') && userSearchBrowser.includes('No users found') && userSearchBrowser.includes("You're offline. Showing saved results.") && userSearchBrowser.includes('View profile') && userSearchBrowser.includes('Search Social') && userSearchBrowser.includes('No results for') && userSearchBrowser.includes('View community'), 'Member search browser coverage must run locally and in CI and exercise the search states and dedicated Social Search filters.');

console.log(`Static verification passed: ${svgFiles.length} Figma import screens, Capacitor Android configuration and no-PWA checks, ${configuredFunctions.length} configured Edge Functions, safe public feeds, proposal interest/report forms, requester consent UI, provider-owned proposal listing and audited contact access, idempotent privacy-rights intake, Sponsor Portal showcase/review separation, Early Access landing/waitlist/legal pages, Supabase client guardrails, SQL/RLS/idempotency/audit markers.`);
