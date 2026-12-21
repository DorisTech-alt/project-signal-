# Project Signal Financial Rules and Compliance Specification

**Version:** 0.1.4 (draft for review)  
**Prepared:** 21 December 2026  
**Product:** Project Signal — Nigeria-first  
**Status:** Design specification only; not legal advice, provider approval, or authorization to accept or disburse live funds.

> **Release rule:** No live subscription billing, sponsor collection, social-reward cycle, scholarship payment, or new payout automation may be enabled solely because this document exists. The operating entity, responsible adults, bank account, Flutterwave account configuration, legal/tax review, and the implementation must all be approved and tested first.

## 1. Decisions and scope

This document is the financial source of truth for the next Project Signal implementation phase. It defines the intended rules while preserving the product's existing campaign and payout model.

| Area | Agreed direction |
| --- | --- |
| Funding model | Combined: subscriptions and sponsors |
| Subscription structure | Free access plus three proposed paid tiers |
| Social contribution rewards | Monthly review and award cycle; not guaranteed monthly income |
| Scholarships/bursaries | Separate, sponsor-restricted education programme |
| User payouts | Manually initiated bank transfers, then reconciled and recorded |
| Payment provider candidate | Flutterwave, subject to written provider approval for the exact use case |
| Currency | NGN for the Nigeria-first release |
| Custody | No user deposit wallet, stored-value account, crypto custody, or pooled user savings |

The first release must not turn Project Signal into a wallet, escrow service, payment aggregator, or financial account for users.

## 2. Flutterwave: subaccounts versus the proposed payout-day process

### 2.1 Decision

**Do not use Flutterwave subaccounts as the place where Project Signal stores users' monthly rewards or scholarship allocations until payout day.** Subaccounts are a split-settlement feature, not a delayed payout queue for individual users.

Flutterwave's current split-payment documentation says that a payment can be split between the merchant and one or more subaccounts, and amounts directed to subaccounts are settled into their associated accounts according to the settlement cycle. Its Nigeria help article says split payments require automatic settlement, not manual settlement. The same help article says payment-link splitting is for single-charge links, not subscription payments or donations. These restrictions make subaccounts a poor fit for the proposed monthly user reward process.

### 2.2 Preferred collection and payout model

Subject to Flutterwave approving the Project Signal business and exact flow in writing:

1. Collect a subscription payment into the approved Project Signal merchant account using an approved Flutterwave checkout or recurring-payment method. Do not attach reward recipients as subaccounts to the subscription checkout.
2. Where Flutterwave approves the configuration, settle the merchant proceeds to the merchant's Flutterwave payout balance rather than automatically splitting them to third-party bank accounts.
3. Maintain Project Signal's internal accounting records separately from the provider balance. A balance shown by Flutterwave is not the Project Signal rewards ledger and must not be presented as a user wallet.
4. On the published monthly payout date, finance staff prepare and approve a payout batch. An authorized operator manually initiates transfers from the approved merchant/payout account or approved corporate bank account to the already verified recipients' bank accounts.
5. Reconcile every transfer against the provider/bank result and statement. Only a confirmed and reconciled transfer may be recorded as paid in Project Signal.

Flutterwave describes payout-balance settlement as an option that can accumulate merchant proceeds until the merchant initiates transfers. This is still subject to its merchant terms, settlement rules, account limits, compliance reviews, and any holds or reversals. It is not an escrow guarantee and does not itself establish that Project Signal may hold money on behalf of users.

### 2.3 Where subaccounts could be appropriate

Subaccounts may be evaluated later for a genuine marketplace transaction where a separately vetted service provider is entitled to a defined share of that specific customer payment and Flutterwave has approved the marketplace arrangement. They must not be used as a workaround for monthly reward liabilities, scholarship funds, or subscription revenue allocation.

Before any such feature is built, confirm the eligible payment methods, settlement mode, fee and stamp-duty treatment, chargeback responsibility, merchant due diligence, and whether the provider must approve each submerchant.

### 2.4 Mandatory Flutterwave confirmation before live use

The authorized Project Signal merchant representative must obtain and retain written answers from Flutterwave covering all of the following:

- Is the proposed legal entity and its actual business model eligible for live collection and payout services?
- Is recurring subscription billing available for the selected NGN payment methods and the intended mobile/web checkout?
- Can the approved account settle to its payout balance, and what are the settlement timing, minimums, limits, fees, holds, and withdrawal conditions?
- Are manual bank transfers to individual campaign-reward recipients and education-award recipients permitted for this account and use case?
- What customer, sponsor, beneficiary, merchant, age, identity, and business documents are required?
- How must refunds, disputes, chargebacks, failed transfers, reversals, and negative balances be funded and handled?
- Are any restrictions imposed on paying minors, paying a guardian or institution on a minor's behalf, or paying people who did not sell goods/services through the platform?
- Does Flutterwave support the exact recurring-payment flow proposed, and can any split-payment feature legally and technically be used with that flow?

Do not infer support for recurring subscription splitting from general split-payment API examples. The current Nigeria help article specifically rules out split payment on subscription payment links; any different API arrangement needs explicit provider confirmation.

## 3. Money categories must remain separate

Project Signal must maintain separate accounting identities for the following categories. A single bank/provider balance does not make these categories interchangeable.

### 3.1 Subscription receipts

Money paid by a member for a clearly described Project Signal service or feature. It becomes company revenue only after successful collection and according to the entity's accounting and tax treatment. The app must not imply that the subscriber owns a share of the merchant balance.

### 3.2 Sponsor-restricted funds

Money a sponsor commits for a named campaign, monthly reward programme, scholarship, or bursary. Record the sponsor, agreement, purpose, amount, currency, permitted costs, beneficiary rules, due dates, restrictions, and refund/unused-fund treatment.

Restricted sponsor money must not be silently reassigned to operations, growth, another campaign, or subscription rewards. Obtain the sponsor's written agreement before changing its use.

### 3.3 Existing Earn campaign commitments

The current Earn product has funded survey and testing campaigns. A campaign must not recruit participants until the required budget is confirmed and the participant cap is covered. Campaign applications, evidence review, campaign decisions, and campaign reward entries remain tied to their campaign records.

**Do not relabel these campaign earnings as social contribution rewards. Do not use the same award twice in two programmes.**

### 3.4 Monthly Signal Rewards

This is a proposed, separate programme for eligible, useful community contributions under published criteria. It is not implemented by the current campaign reward ledger. Each monthly cycle must have a separately approved budget, criteria, review evidence, award decisions, and payable records.

### 3.5 Scholarships and bursaries

These are restricted education awards, not subscription benefits, campaign earnings, or general-purpose reward credits. Keep a separate programme, application, review, approval, funding, disbursement, and close-out record. Unused scholarship funds remain restricted until the agreement permits a different treatment.

### 3.6 Payable rewards are not a wallet

A displayed amount is an accounting record of an approved obligation, subject to verification, dispute, legal eligibility, and the published payout conditions. It is not a deposit account, stored-value facility, transferable balance, user top-up, or promise of a fixed income. Users cannot deposit, transfer to one another, buy, or trade this amount.

Project Signal must not introduce user cash top-ups, peer-to-peer transfers, a general-purpose wallet, escrow, pooled user savings, crypto custody, or a redeemable token as part of this specification.

## 4. Subscription plans and billing rules

### 4.1 Proposed plan catalogue

The earlier planning figures are provisional configuration values, not final prices or a claim that the market has validated them.

| Plan | Proposed monthly price | Rule |
| --- | ---: | --- |
| Free | ₦0 | Retain core participation and safety features |
| Signal Basic | ₦700 | Paid convenience/extra product features only |
| Signal Plus | ₦1,500 | Additional product features only |
| Signal Premium | ₦3,000 | Highest paid feature tier, not higher financial priority |

The product owner must approve the final names, prices, exact feature entitlements, billing interval, applicable taxes, and refund wording before enabling checkout. Prices and entitlements must be stored as server-controlled configuration, not hard-coded as a trusted client value.

### 4.2 Fair-access requirements

- Core account access, ordinary social participation, reporting, blocking, privacy controls, academic verification, and the ability to see or apply for eligible scholarships must not be sold as premium privileges.
- A paid tier must not improve a person's scholarship score, award score, review position, academic-verification decision, moderation outcome, or payout queue priority.
- Free members must not be excluded from a monthly reward cycle merely because they did not subscribe.
- A subscription is payment for product features, not a donation, investment, reward deposit, scholarship contribution, or purchase of guaranteed earnings.
- No plan may promise an award, bursary, employment, admission, or a minimum monthly return.

### 4.3 Subscription state machine

Use explicit server-side states:

- `pending`: checkout started; no paid entitlement.
- `active`: transaction independently verified and the paid period is valid.
- `past_due`: renewal failed; apply only a clearly disclosed, configurable grace policy.
- `cancel_at_period_end`: renewal stopped; existing paid access continues until the paid-through date.
- `expired`: paid-through date has passed.
- `refunded`: a refund has been confirmed; reverse the related entitlement/financial posting under the refund policy.
- `disputed`: a chargeback/dispute is open; apply documented risk controls without deleting the history.

A checkout redirect or client success screen is not proof of payment. Verify the payment server-side with Flutterwave and bind it to the correct user, plan, NGN amount, and internal invoice. Verify webhook authenticity, deduplicate provider event IDs and transaction references, and make event processing idempotent. Never grant duplicate subscription periods because a webhook was delivered more than once.

### 4.4 Renewals, changes, and refunds

- Tell the user the amount, currency, billing interval, renewal behaviour, and cancellation path before payment.
- Do not enable recurring billing until the provider's recurring-payment method and consent requirements are confirmed.
- Cancellation stops future renewals; it does not silently erase a period already paid for.
- Plan upgrades/downgrades take effect at a disclosed time. Version one should avoid complicated prorations unless those calculations and refund rules are separately implemented and tested.
- Publish a plain-language refund policy before payment. All refunds must reference the original transaction and be recorded as new financial events, not edits to history.
- A refund, chargeback, failed renewal, or reversed payment must update entitlements according to a disclosed rule and must never create a negative or duplicate reward allocation.
- Provide a receipt and in-app billing history for every verified payment.

## 5. Revenue allocation policy

### 5.1 Allocation base

The proposed allocation percentages apply only to **eligible net subscription receipts**, not to a raw checkout amount and not to sponsor-restricted funds.

For each close period, finance calculates eligible net subscription receipts after identifying and accounting for provider processing fees, refunds, chargebacks, and applicable taxes and statutory levies. **Do not deduct a separate company growth/reserve amount before applying the percentages below.** The 20% Growth and Reserve allocation is the designated allocation for company reserves and approved future-building projects. The accountant must confirm the final accounting treatment before this formula is used in production.

### 5.2 Proposed allocation percentages

| Allocation | Share of eligible net subscription receipts |
| --- | ---: |
| Signal Rewards programme | 25% |
| Education Fund | 25% |
| Operations | 30% |
| Growth and reserve | 20% |
| **Total** | **100%** |

These are planning targets, not a promise that a fixed amount will be available every month. They must be configurable, versioned, approved before the period begins, and never retroactively changed to reduce an already-approved beneficiary award.

### 5.3 Operations allocation: company budget, not automatic personal shares

The 30% Operations allocation is a budget for approved Project Signal operating costs. It may fund reasonable, documented compensation for team members and a reasonable founder salary where the founder performs an actual role and the payment is properly approved, documented, affordable, and permitted by the operating entity's legal and tax requirements.

This allocation is **not** an automatic 30% personal share for the founder or team, and it must not be divided equally or paid out simply because someone has a project title.

- Team compensation must follow documented roles, work performed, and written employment or contractor terms.
- Founder salary must be separately approved and recorded as compensation for work, not treated as an automatic ownership distribution.
- Hosting, software, APIs, support, accounting, legal, compliance, administration, and approved marketing are also valid operating costs.
- Unspent Operations allocation remains company funds; it does not automatically become a personal payment or dividend.
- Dividends or other owner distributions are separate decisions and may be made only where legally permitted, properly approved, and supported by the entity's accounts, solvency, and tax treatment.
- Spending must remain within an approved operating budget and be supported by records.

The Operations allocation is a ceiling/budget category, not a requirement to spend the full 30%. Compensation amounts and timing must be set from actual responsibilities and available cash, not from an assumed fixed percentage of gross revenue.

### 5.4 What the 20% Growth and Reserve allocation covers

The 20% Growth and Reserve allocation covers both company reserves and approved projects that build or expand Project Signal. Examples include:

- Saving for a future physical Project Signal office, including a properly approved lease, fit-out, construction, or purchase project where legally and financially appropriate.
- Office furniture, computers, networking, security, and other business equipment.
- Product expansion, new infrastructure, additional services, and long-term technology investments.
- A company contingency reserve for genuine future operating needs and unexpected business costs.

This 20% is one combined allocation; do not create another automatic reserve deduction before calculating the 25% / 25% / 30% / 20% split. Finance may decide how much of the 20% to retain as cash reserve and how much to commit to an approved growth project, based on a documented budget and cash-flow forecast. A physical-office project is not automatically authorized just because the allocation exists: it requires a written business case, cost estimate, approval by the authorized company decision-makers, and appropriate accounting, tax, property, and legal checks.

The allocation belongs to the operating company. It is not personal spending money for the founder or team. Sponsor-restricted funds, scholarship funds, campaign budgets, and amounts already owed to users must never be diverted to an office or another growth project. If the 20% allocation is insufficient, defer or separately fund the project rather than taking money from restricted programmes or approved user awards.

### 5.5 No double counting

- Record subscription allocation runs by period and source transaction range.
- A single source amount may be allocated only once.
- Sponsor-restricted rewards and scholarship contributions are recorded separately from the subscription percentages.
- Campaign sponsor funding must first satisfy the campaign's own commitments and cannot be counted again as Signal Rewards funding.
- Do not calculate awards from a projected subscriber count or unpaid invoice.
- Unsettled, refunded, disputed, or chargeback-exposed amounts are not treated as freely spendable award funds.
- Reconciliation differences stop the allocation run until resolved.

### 5.6 Example for planning only

If eligible net subscription receipts for a closed period were ₦1,000,000, the proposed accounting targets would be ₦250,000 for Signal Rewards, ₦250,000 for the Education Fund, ₦300,000 for operations, and ₦200,000 for growth/reserve. This is an illustration of the formula, not a revenue forecast or guaranteed funding level.

## 6. Monthly Signal Rewards rules

### 6.1 A monthly cycle is a review schedule, not guaranteed income

A cycle may award rewards only when it has an approved budget, sufficient cleared funding, published criteria, reviewer capacity, and an approved final decision list. If any condition is not met, the programme may be paused or the cycle closed with no awards. Do not promise every active member a payment.

### 6.2 Monetization opt-in and minimum participation eligibility

Monetization is an opt-in setting, not a promise of earnings or a payment request. A member must switch monetization on to be considered for the monthly Signal Rewards programme. Switching it on does not itself make the account eligible, guarantee selection, create a payable balance, or guarantee an award.

For the first release, the proposed minimum eligibility gate is:

1. Monetization is switched on before the cycle's published opt-in cutoff.
2. The account is at least 30 days old at the eligibility snapshot.
3. During the preceding 30-day assessment window, the member has been meaningfully active on at least 8 distinct calendar days.
4. The member has made genuine, useful contributions during that window. Qualifying contribution types may include original posts, relevant and constructive comments, helpful answers, and other meaningful community participation.
5. The account is in good standing and passes the programme's account-integrity and anti-abuse checks.
6. The member meets the applicable legal, age, identity, recipient, and payout requirements before any cash award can be disbursed.

The 30-day account-age and 8-distinct-day thresholds are initial policy settings for review before launch. They must be configurable and versioned by cycle, and changes apply prospectively with reasonable notice. Do not require daily activity, a fixed number of posts, or repetitive engagement. Low-quality, copied, automated, spam-like, or artificially coordinated activity does not count as meaningful participation. A user may meet the minimum activity gate without being selected for an award.

The purpose of the minimum gate is to establish sustained, genuine participation and make monthly review manageable. It must not be used to obstruct valid, already-approved payouts or to avoid paying an award that has become an approved obligation.

### 6.3 Private assessment and user-visible statuses

Project Signal must not expose numerical reward points, internal scores, score breakdowns, private ranking/leaderboards, internal scoring weights, or detailed anti-abuse detection methods to members. Do not publish a points-per-action schedule or allow members to calculate a guaranteed cash amount from activity.

The programme team may use a private, versioned assessment framework to compare contribution quality, originality, helpfulness, constructive participation, consistency, safety, and integrity. Internal weights and detailed detection signals may remain confidential to reduce gaming, but the broad assessment categories, minimum eligibility requirements, cycle dates, available budget, award bands/caps, decision timeline, and appeal route must be published. Confidential scoring must not become arbitrary or discriminatory: reviewers must use consistent evidence-based criteria, record reasons, manage conflicts, and provide an understandable reason category when a decision is challenged.

The member-facing interface should show status labels rather than points or rankings:

- **Monetization off:** the member has not opted in.
- **Not eligible:** one or more published minimum requirements are not met; show a safe, general reason category where practical.
- **Eligible:** the minimum requirements are met and the account may be considered; this is not an award approval.
- **Under review:** the monthly contribution assessment is in progress.
- **Award approved:** an award has been approved within the funded cycle.
- **Payment processing:** an approved payment is being handled.
- **Paid:** payment has been confirmed and reconciled.

Do not show other members' statuses, internal scores, reviewer notes, private evidence, or comparative ranks. A member must be able to find the public eligibility rules and request correction or appeal an adverse eligibility/award decision through the published process.

Do not use raw likes, views, follows, follower counts, comment totals, reposts, invitations, paid plan status, account age beyond the minimum gate, or school prestige as direct measures of contribution quality. Popularity and posting volume must not substitute for meaningful participation. Members with smaller audiences must have a fair opportunity to qualify.

### 6.4 Fairness, integrity, and appeals

- Evaluate useful, authentic contributions against the published rubric with human review; automated scoring may assist triage but must not make the final adverse decision alone.
- Do not let subscription status, wealth, school prestige, or the ability to buy promotion influence award decisions.
- Detect duplicate accounts, copied submissions, coordinated manipulation, harassment, spam, fake engagement, and attempts to game the scoring system.
- Apply proportionate action, explain material decisions, and provide a reasonable appeal/correction route with a reviewer who was not the original decision-maker where practical.
- Keep reviewer notes private, factual, access-controlled, and limited to what is necessary.
- Declare reviewer conflicts of interest and reassign conflicted cases.
- Permit a programme pause when fraud, funding, safeguarding, or reviewer-capacity concerns arise.

### 6.5 Award allocation and no-guarantee rule

Before the cycle begins, publish the total available budget, award categories or bands, maximum award per person, tie-break process, decision date, appeal window, and expected payout window. The programme owner and finance approver must confirm that awards fit within cleared funds. Do not invent fixed award amounts or recipient counts in this specification; set them in each approved cycle notice.

If eligible candidates exceed the funded capacity, use the published rubric, documented tie-break rules, and review process. Do not promise a minimum award, guaranteed monthly income, or a payment merely for being active. If the cycle is paused or has no awards, explain the reason at programme level without exposing private applicant information.

### 6.6 Referral policy — non-cash recognition only

Project Signal may provide personal invite links or referral codes for organic community growth, but version one has no cash, wallet credit, subscription discount, token, prize draw entry, or other cash-equivalent referral reward.

- Referral tracking is for attribution, abuse prevention, and measuring genuine voluntary growth.
- A non-cash recognition badge or acknowledgement may be offered for verified, genuine community introductions under published rules.
- Referral activity must not increase a monthly Signal Rewards score, scholarship score, academic-verification priority, moderation priority, or payout priority.
- Do not reward mere installs, sign-ups, downloads, or unverified registrations.
- Prohibit self-referrals, duplicate/fake accounts, purchased sign-ups, spam invitations, coercive recruitment, and misleading claims about earnings or benefits.
- Users must be able to use Project Signal without inviting anyone. Do not make referrals a condition of core access, scholarship application, or reward eligibility.
- Any future cash-equivalent referral programme requires a separate policy, budget, legal/provider review, fraud controls, and explicit approval before launch.

### 6.7 Founding Member and early-user recognition

Project Signal will offer a **permanent Founding Member profile badge** to accounts that meet the published founding-period eligibility rules. The badge is recognition of early membership, not a financial entitlement.

Before public launch, the product owner must publish and freeze:
- the official founding-member enrolment start and end dates;
- the qualifying account-creation and account-standing requirements;
- how existing beta/test accounts are treated;
- the verification and appeal process for badge assignment; and
- the date after which no new Founding Member status can be earned.

Do not backdate or silently extend the founding period after seeing who qualifies. Apply the same published rules to all accounts. The badge remains on the qualifying account as a historical recognition marker, subject to ordinary account integrity and safety enforcement; it does not promise lifetime product access, cash, scholarships, guaranteed rewards, or immunity from moderation.

Other optional non-financial recognition may include an Early Tester badge for meaningful product feedback, a Community Contributor badge for sustained helpful conduct, consent-based acknowledgement on a founding-members page, and invitations to beta tests or feedback sessions. These are separate recognitions with published criteria and must not confer financial, academic, moderation, or payout preference.

### 6.8 Award states

Suggested states are `draft`, `open`, `closed`, `under_review`, `approved`, `payable`, `paid`, `rejected`, `disputed`, `cancelled`, and `reversed`. Only approved awards from a funded cycle may become payable. Every state change must record the actor, timestamp, reason, source budget, and immutable reference.

## 7. Scholarship and bursary rules

The scholarship system is a separate future module; it does not exist in the current implementation.

Before accepting applications, each programme must publish the sponsor/funder, purpose, eligible schools/courses/levels, location restrictions if any, application dates, selection rubric, required evidence, award amount or payment method, reviewer process, decision dates, appeal route, privacy notice, and what happens to unused funds.

Minimum controls:

1. The programme budget and source restrictions are confirmed before applications open.
2. Eligibility criteria are objective, accessible, and not based on buying a subscription.
3. Reviewers declare conflicts of interest and cannot approve their own relatives, their own applications, or cases where they have a financial interest.
4. Where practicable, use at least two independent reviewers for shortlist/award decisions and retain a reasoned decision record.
5. Provide a fair appeal or correction process, including where an application was incomplete or evidence could not be checked.
6. Keep scholarship evidence separate from public profiles, social posts, campaign evidence, and ordinary KYC files.
7. Pay only to an approved school, institution, guardian, or beneficiary destination allowed by the programme terms and applicable law; retain proof of disbursement and a close-out record.
8. Do not divert scholarship funds into operating expenses, monthly rewards, or general payouts without written authorization from the funder and legal/accounting review.

For applicants who are minors, use a separately designed, age-appropriate guardian/consent and disbursement process that is verified and legally reviewed. The current adult-only reward-payout flow must not be bypassed or reused as a shortcut for a minor's scholarship payment. The existing student-verification timestamp alone is not proof of guardian identity or independently verified consent.

## 8. Manual bank payout rules

### 8.1 Existing implementation baseline

The current code already has a campaign reward ledger, payout destinations, and payout requests. The existing payout request requires independent adult verification, approved KYC, a verified destination, available approved rewards, and a minimum of ₦100. The database reserves requested amounts so the same rewards cannot be requested twice at the same time. The ledger is append-only and uses unique references.

The existing process is manual: staff initiate the bank transfer outside the app, then record a payment reference and mark the request paid. No Flutterwave bank-transfer integration or independent bank-account ownership verification is currently connected.

### 8.2 Gaps to close before live expansion

- The current payout request schema has `requested`, `under_review`, `approved`, `paid`, `rejected`, and `cancelled`; it lacks explicit `processing`, `failed`, and `reversed` states.
- The current review RPC exposes approval, rejection, and paid decisions through the same finance-review permission. It does not provide the required separation between approval and transfer execution.
- A dedicated idempotency key for repeated payout-request submissions was not identified in the current schema.
- A configurable maximum per payout, per-user daily/monthly limit, payout-batch reconciliation, and provider transfer-status verification were not identified.
- Provider transfer execution and bank ownership/name matching are not integrated.

Do not claim these controls exist until the database, server functions, admin UI, and tests enforce them.

### 8.3 Required payout state machine

The target flow is:

`requested` → `under_review` → `approved` → `processing` → `paid`

Alternative outcomes are `rejected`, `cancelled`, `failed`, `disputed`, or `reversed`. A failure or reversal must never be represented as paid. Reversal requires a linked compensating ledger entry; do not edit or delete the original payout record.

Rules:

- Create one idempotency key per user payout request. Repeated taps/retries with the same key return the original request, not a second reservation.
- Recheck adult eligibility, KYC status, destination status, minimum/maximum, rate limits, available balance, and applicable programme rules on the server and in the database transaction.
- Reserve the amount on request. Keep it reserved through review, approval, and processing. Release it only on a valid rejection/cancellation/failure transition.
- Prevent self-review. The reviewer cannot approve their own request or payout.
- Require an authorized finance approver to approve the request. A different authorized payout executor initiates the bank transfer. A reconciliation officer confirms the result against an independent provider/bank record. One person must not create, approve, execute, and reconcile the same payout.
- Record the exact approved amount, destination reference, beneficiary-name check result, bank, masked account label, transfer reference, transfer timestamp, executing operator, and reconciliation result.
- Never store full bank-account details or identity numbers in application logs, audit metadata, notifications, or ordinary admin tables.
- Mark `paid` only after the bank/provider confirms success and reconciliation matches the amount, currency, and intended beneficiary.
- Use a unique external transfer reference and unique ledger posting reference. Duplicate webhooks, repeat operator submissions, and repeated admin clicks must not create duplicate payments or debit the reward ledger twice.
- If the transfer is pending, leave it in `processing`. If it fails, record the provider/bank failure evidence and release or re-reserve funds according to the verified outcome. If it is reversed after success, open a case and append a compensating ledger entry.
- Show the recipient the gross award, any disclosed payout fee, expected net amount, status, and reference. Do not charge hidden fees or promise an exact bank arrival time that the provider has not confirmed.

The existing ₦100 minimum remains the baseline until a properly reviewed configuration change is implemented. New maximums and velocity limits must be configured before increasing payout volume.

### 8.4 Monthly payout operations

For each monthly run: freeze the approved batch; compare the batch total with the programme's available cleared budget; check destination and eligibility again; obtain approval; transfer; reconcile each recipient separately; resolve failed/duplicate/returned transfers; append ledger postings; publish a summary; and close the batch with a signed finance report.

A payout calendar is a target window, not a guarantee. Publish delays and pauses promptly, and never mark a payment complete to clear an operations queue.

## 9. Roles, separation of duties, and adult authority

The current role set includes finance reviewer and campaign reviewer, but the proposed controls require finer separation. Add new roles only through reviewed database migrations and server-side authorization—not by changing frontend labels.

| Proposed role | Allowed responsibility | Must not do |
| --- | --- | --- |
| Billing operator | Match incoming subscription transactions and invoices | Approve own adjustments or pay awards |
| Finance reviewer | Review payout request, destination, evidence, and exceptions | Execute or reconcile the same payout |
| Finance approver | Approve funded payout batches and exceptional adjustments | Initiate and reconcile the same transfer |
| Payout executor | Initiate approved bank transfers and attach references | Approve own batch |
| Reconciliation officer | Match bank/provider settlement and transfer results | Change award eligibility or approve own payout |
| Reward programme reviewer | Assess monthly contribution evidence against published rubric | Change programme budget or execute payments |
| Scholarship reviewer | Assess applications using published criteria | Access unrelated KYC or payment data |
| Scholarship approver | Approve award list and funding availability | Execute and reconcile own award batch |
| Administrator | Manage access and operational configuration under audit | Bypass dual control or silently change financial history |

At least two distinct authorized adults must participate in material payment approval and execution. Staff permissions must be least-privilege, MFA-protected, logged, reviewed periodically, and removed promptly when no longer needed.

The Flutterwave merchant account and bank mandate must belong to the genuine operating entity and be managed by an adult who is legally authorized to represent that entity. Where a founder is a minor or otherwise cannot hold the required authority, a genuinely authorized adult/legal representative and eligible entity must take responsibility transparently. Do not borrow another person's identity, misstate beneficial ownership, or bypass provider age, KYC, business, or authorization checks.

## 10. Age, student, privacy, and safeguarding requirements

- Preserve the current adult-verification gate on cash reward payouts until counsel and the provider approve any different recipient policy.
- Do not let a self-declared age checkbox or a student tag substitute for independently verified eligibility.
- Student status and adult identity/KYC status are different decisions. Academic verification must never automatically grant payout eligibility.
- Under-18 members must not be asked to evade age checks, submit another person's identity as their own, or use an adult's bank details without a properly authorized and documented arrangement.
- For child data where consent is the lawful basis, follow the Nigeria Data Protection Act requirements for parent/guardian consent as applicable and appropriate age/consent verification. Use clear notices, data minimization, restricted access, retention limits, and secure deletion.
- Bank details, KYC evidence, scholarship documents, and guardian records are private financial/identity data. Keep them in restricted server-side storage; mask them in user and staff interfaces; never expose them in public feeds or analytics exports.
- Complete a data-protection impact/risk assessment for KYC, payment, reward scoring, student, and scholarship workflows before enabling the new processing.
- Do not reuse scholarship evidence for marketing, social ranking, or unrelated verification.

The current student academic verification migration records a guardian-consent timestamp based on an application input. That timestamp must not be described as independent proof of guardian identity or a verified guardian consent process.

## 11. Accounting, reconciliation, and audit

Use NGN integer minor units (kobo) for database money values. Never use floating-point values for posted money calculations.

The accounting model must provide an immutable, source-linked record for:

- gross subscription charges, provider fees, settlement proceeds, refunds and chargebacks;
- subscription entitlement periods and outstanding receivables;
- sponsor commitments, restricted balances, campaign obligations, and unused funds;
- subscription allocation runs and each programme's approved budget;
- approved user rewards and scholarship award liabilities;
- payout reservations, approvals, transfers, fees, failures, reversals, and final reconciliation;
- taxes, statutory levies, provider balances, and company bank balances.

Every financial event must have a unique internal reference and, where applicable, a provider/bank reference. Corrections are new reversing/adjustment entries linked to the original; no update/delete of a posted ledger record. Daily reconciliation is preferred when payment volume warrants it; each monthly close must reconcile the provider settlement statement, payout balance, company bank statement, outstanding liabilities, and ledger.

Keep a reserve policy for chargebacks, refunds, bank transfer reversals, provider holds, and operational contingencies. Its amount must be set by finance and the accountant from actual exposure; do not invent a percentage or distribute restricted funds to cover an unrelated shortfall.

## 12. Tax and legal review

Before launch, a Nigerian accountant/tax adviser must classify subscription income, sponsor receipts, campaign payments, rewards, scholarships, provider fees, refunds, and any withholding/VAT obligations. Maintain invoices/receipts, transaction statements, records of sponsor restrictions, award evidence, and tax records. Do not hard-code a tax percentage into the product based on a generic assumption.

A Nigerian payments/commercial lawyer must review whether the exact collection, internal award-liability, scholarship, and manual payout design is permitted for the chosen entity and provider arrangement. The CBN's payment-service framework states that only Mobile Money Operators are permitted to hold customer funds; the exact legal characterization of Project Signal's merchant receipts, sponsor restrictions, and payable awards requires professional assessment. This design therefore prohibits customer deposits and stored-value functionality and requires Flutterwave's written approval of the merchant use case.

## 13. Repository implementation map

This section is a design plan, not a claim that the following features or tables exist.

### Existing components to preserve

- `earning_campaigns`, `campaign_applications`, evidence/review/appeal operations, and campaign funding confirmation;
- append-only `reward_ledger` for campaign-related cash rewards;
- `payout_destinations` and `payout_requests`;
- current KYC and independent adult-verification requirements;
- current no-wallet/no-custody/non-guaranteed-earnings product promise.

### New domains to add only after this specification is approved

1. **Billing:** server-controlled plan catalogue, subscription lifecycle, invoice/payment records, provider webhook event log, refunds and chargebacks.
2. **Finance:** settlement batches, provider/bank reconciliation, versioned allocation runs, source/destination account mapping, restricted sponsor-fund tracking, and finance close reports.
3. **Signal Rewards:** monthly cycle budgets, published scoring criteria, eligibility snapshots, review decisions, appeals, award liability ledger, and cycle close.
4. **Scholarships:** restricted programmes, applications, document handling, reviewer assignments, conflict declarations, decisions/appeals, disbursements, and close-out.
5. **Payout controls:** idempotency keys, `processing`/`failed`/`reversed` states, distinct approval/execution/reconciliation actors, provider references, and payout-batch records.

Use separate ledgers or ledger partitions with explicit source types and foreign keys. Do not repurpose the existing campaign reward ledger for subscription accounting, scholarship grants, or monthly social awards.

### Migration and deployment guard

The current branch contains 18 migration files. The branch's `supabase/README.md` says 16, while `docs/BACKEND-DEPLOYMENT.md` says 18 and describes a previous remote inspection with pending migrations. These documents are inconsistent. The student academic verification migration is timestamped 22 December 2026, which is after this document's preparation date. **Do not deploy, replay, rename, or repair migrations until the live Supabase migration history and schema have been freshly inspected and reconciled.**

No database migration, payment integration, provider credential, or live payment setting is part of this document change.

## 14. Test and launch gates

Do not enable live billing or payout operations until all applicable gates pass.

### Provider and entity
- Eligible operating entity and genuine authorized signatory confirmed.
- Flutterwave live account approved for the exact products and manual payout use case.
- Written confirmation of payout-balance settlement, transfer permissions, recurring collection support, fees, limits, and chargeback procedures.
- Business bank account and authorized signatories independently verified.
- Legal, accounting, tax, privacy, and safeguarding review completed.

### Engineering and data
- Server-side payment verification and webhook signature checks tested.
- Duplicate webhook, duplicate checkout, retry, race-condition, refund, chargeback, reversal, and failed-transfer tests pass.
- Amounts use integer kobo and all references are unique/idempotent.
- RLS, Edge Function authorization, staff MFA, and role-separation tests pass.
- No payment secret, service-role key, bank account number, or identity number appears in the app bundle, browser source, public logs, or repository.
- Staging tests prove that a subscription cannot create a reward, reward cannot create scholarship credit, and no plan can improve reward or scholarship ranking.
- Payout tests prove that requests reserve funds, two different staff actors approve/execute, a transfer cannot be paid twice, and every reversal is append-only.
- Monthly allocation and programme budgets cannot exceed cleared eligible funding.
- A pause/kill switch blocks new billing, applications, awards, and transfers without corrupting existing records.

### Operations
- Written procedures, staff training, role assignments, conflict declarations, support contact, dispute handling, and incident escalation are ready.
- A full reconciliation drill has been completed using test transactions and bank/provider statements.
- User-facing plan terms, refund rules, reward criteria, scholarship criteria, fees, payout timelines, and privacy notices are published and versioned.
- First live pilot has capped amounts, capped participants, manual approval, and daily reconciliation.

## 15. Decisions intentionally left open

These must be resolved before implementation or launch:

1. Final legal operating entity and authorized adult representatives.
2. Flutterwave's written approval for subscription collection and manual recipient payouts.
3. Whether subscription billing will be one-time monthly checkout or recurring billing, based on provider support and user consent.
4. Final plan names, prices, and exact entitlements.
5. Final accounting/tax treatment and any reserve methodology.
6. Final cycle-specific award amounts, per-person caps, tie-break details, appeal window, and participant eligibility.
7. Scholarship sponsor agreement, award criteria, and minor-safe disbursement model.
8. Payout minimum/maximum, frequency, limits, fees, and exact two-person operating roster.
9. Official founding-period dates and detailed account qualification rules before Founding Member badge launch.
10. Fresh Supabase migration history and schema audit before any financial schema work.

---

## References

Provider and regulatory references checked for this draft on 21 December 2026:

- [Flutterwave — Split Payments](https://developer.flutterwave.com/docs/split-payments) (subaccounts, split rules, settlement to subaccounts; updated 13 September 2026).
- [Flutterwave Nigeria — Split Payments with Sub-accounts](https://flutterwave.com/ng/support/payments/split-payments-with-sub-accounts) (automatic-settlement requirement; payment-link restriction for subscriptions/donations; subaccount settlement history).
- [Flutterwave Nigeria — Settlement to Payout Balance](https://flutterwave.com/ng/support/payments/manual-settlements) (settling proceeds to payout balance and initiating transfers).
- [Flutterwave — Settlements](https://developer.flutterwave.com/docs/payment-operations/settlements) (settlement requirements, collection balance, settlement destination; updated 14 December 2026).
- [Flutterwave Nigeria — Terms and Conditions](https://www.flutterwave.com/ng/terms) (merchant and settlement terms; review the current agreement applicable to the approved account).
- [Central Bank of Nigeria — New Licence Categorisations for the Nigerian Payments System](https://www.cbn.gov.ng/out/2020/ccd/categorization%20of%20psps.pdf) (payment-service categories and customer-fund holding framework).
- [Nigeria Data Protection Act 2023 — NDPC official copy](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf) (including section 31 on children/persons lacking legal capacity, age and consent verification).

This specification should be reviewed by the responsible adult/entity representatives, a Nigerian payments lawyer, a tax/accounting professional, and Flutterwave before implementation of live money movement.
