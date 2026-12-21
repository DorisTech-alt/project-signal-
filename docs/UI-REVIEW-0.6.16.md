# Screen and guidance review — 0.6.16

Date: 20 October 2026.

| Area | Visible task content | Operating guidance |
| --- | --- | --- |
| Launch and signup/login | Branded splash/introduction, compact form, code/timer and useful errors | Existing account/login/recovery topics in Help |
| Home | Shortcuts, recent services/news and actual loading/empty/error states | Section guides and introduction replay |
| Services / Communities / News / Earn / campaign links | Listings and relevant forms, required eligibility/status, terms, amounts and risk/consent details | Product instructions and detailed procedures in searchable Help |
| Account | Account identity and one selected category: Profile, Security, Verification or assigned Staff tools | Tab-specific Help; no stack of all settings forms |
| Verification | Requested fields, document upload controls, progress/status, consent and a direct evidence/privacy guide button | Evidence types, data use, storage/retention and operating instructions in the identity/privacy guide |
| Requests / Review / Offers | One main column with draft, fields, age/submission terms, actual offer terms and result/reference | Writing, summary privacy and offer procedures in Help |
| Contact sharing | Recipient, proposal, purpose, fields, expiry and explicit consent/revoke controls | Detailed sharing/access procedure in Privacy Help |
| Messaging | Conversation list, messages, compose controls and error/status feedback | Membership explanation, photo/message limits, retention and procedures in Help |
| Notifications | Updates, read state, paging/Retry and device preference controls | Push requirements, permission and delivery explanation in Help |
| Staff tools | Assigned actions, evidence/review fields and MFA/access state | Review procedures and account-access instructions in Staff Help |
| Privacy | Actual request form, tracked history/status and deletion consequence | Detailed account/control explanation in Help |

The review found and removed remaining long static descriptions and decorative instruction panels. Important decision information was retained beside its action: published terms, recipient/scope/expiry, explicit consent, submission acknowledgements, withdrawal availability and errors. Nothing was hidden with CSS to make a screen appear shorter; guidance is rendered in Help.

Validation includes eleven browser suites, the full regression suite, production bundle and Android asset sync. The new screen-guide suite verifies guide search and no-results, category isolation, keyboard tabs, staff-tab restriction, contextual topics, accessible identity evidence/privacy notice and 320–1440 pixel layouts. Account, form and Help screenshots were inspected internally. Existing feature tests follow the new navigation and continue testing their operations with backend fixtures.

Native Android compilation, real email delivery and Firebase delivery are not certified by this UI review. Build/install the new APK and check your actual handset, large text, keyboard and Android Back behaviour before launch.
