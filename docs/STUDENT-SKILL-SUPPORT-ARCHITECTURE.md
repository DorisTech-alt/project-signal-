# Project Signal — Student Skills Support Architecture

**Status:** Architecture proposal only. This is not a live sponsorship programme, and applications or sponsor payments must not be accepted until the safeguarding, provider-review and finance workflows described here are implemented and tested.

## Purpose

Add a practical training pathway alongside the student community and professional trade communities. A student could request support to learn a skill such as phone repair, plumbing, electrical installation, barbing, hair styling, tailoring, auto mechanics, solar/inverter installation, carpentry, welding, tiling, catering or baking.

The programme should fund verified training, not promise employment or treat a course certificate as proof that someone is a licensed professional.

## Product structure

1. **Skill catalogue.** A moderated Nigeria-first catalogue with a stable skill ID, display name, trade category, safety level, minimum training requirements and the related professional community. One skill can map to more than one trade community where appropriate.
2. **Student skill profile.** Linked to the existing student account and academic-verification record. Students select an intended skill, learning stage and broad state/LGA. Public profiles show only the selected skill and approved progress badge; identity, school evidence, guardian details and application evidence remain private.
3. **Training-provider directory.** Only reviewed workshops, schools, master craftspersons and vocational centres can receive programme-funded learners. Provider review checks identity, relevant occupation experience, references, venue/workshop safety, supervision, fees, course duration and what practical equipment is available.
4. **Sponsor programmes.** An approved sponsor funds a defined skill, location, cohort size, training scope, duration and total budget. Each programme has clear eligibility and a published statement of what the funding covers.
5. **Student applications.** The student applies to a specific funded programme, selects a skill and approved training provider (or requests matching), explains their learning goal and confirms the stated terms. Applications enter a review queue.
6. **Training awards and milestones.** Approved support is recorded against a specific student, programme and provider. Attendance, practical milestones and completion evidence are reviewed before payments are authorised.
7. **Finance ledger.** Sponsor deposits, reserved award amounts, provider invoices, approved disbursements, reversals and reconciliation references are immutable ledger entries. The programme budget cannot be overspent.

## Suggested data model

| Entity | Purpose |
|---|---|
| `student_skill_catalog` | Approved trade/skill taxonomy, safety level and community mapping |
| `student_skill_profiles` | Private student skill interests, level, location and learning goals |
| `student_skill_providers` | Vetted workshops, trainers and vocational centres |
| `student_skill_programmes` | Sponsor-funded programme scope, eligibility, location, budget and state |
| `student_skill_applications` | Student application, review status and guardian-consent state |
| `student_skill_awards` | Approved funding allocation between programme, student and provider |
| `student_skill_milestones` | Attendance, practical work, assessment and completion checkpoints |
| `student_skill_ledger` | Immutable funding, reservation, provider payment and reversal entries |
| `student_skill_evidence` | Private references to consent, attendance, assessment and provider invoices |

All application, evidence, award, milestone and ledger tables should be service-role only behind authenticated Edge Functions and explicit role checks. Do not expose private identity documents, guardian contact information, bank details or evidence object paths in public directory responses.

## Safeguards for students under 18

- Determine age from independently checked evidence; do not trust a client-supplied age flag.
- Require verified guardian consent before a minor is shortlisted or enrolled. Store a verification outcome and restricted evidence reference, not public guardian contact details.
- No direct cash payout to a minor. Pay the approved training provider against verified invoices and milestones.
- No unsupervised sponsor-to-student direct messages. Communication stays staff-mediated, with clear reporting and safeguarding escalation.
- Require age-appropriate training, competent supervision, protective equipment and safe workshop arrangements, especially for electrical work, welding, tools, chemicals and rooftop/solar work.
- A student may withdraw; evidence and finance records remain subject to the platform's documented retention and dispute process.

## Approval and payment sequence

`draft → sponsor/funding review → funded → applications open → student review → guardian check (where required) → provider placement → award approved → milestones → provider invoice review → finance payment → reconciliation → completion`

No award should be shown as paid until the finance ledger and reconciled provider-payment reference confirm it. Unused funds are returned or carried forward according to the sponsor agreement; they must never be converted into student wallet balance automatically.

## Roles and audit

- **Programme editor:** creates skill and programme drafts.
- **Provider reviewer:** validates training providers and workshop safety.
- **Student-support reviewer:** checks academic status, eligibility and applications.
- **Safeguarding reviewer:** checks guardian consent and concerns involving minors.
- **Finance reviewer:** confirms sponsor funds, approves provider invoices and reconciles transfers.
- **Auditor/admin:** sees the complete audit trail but cannot silently edit ledger history.

Every decision records the actor, timestamp, reason, target, previous state and new state. Separation of duties is required: the programme creator must not approve their own provider, student award or payment.

## Rollout phases

1. Publish the Nigeria skill catalogue and matching community groups.
2. Onboard and review a small set of training providers.
3. Test student applications and safeguarding consent with synthetic data only.
4. Add sponsor agreements, funding confirmation and a capped pilot cohort.
5. Test milestone verification, provider payments, reversals and reconciliation before public launch.

Until those pieces exist, the Communities Help guide may describe Student Skills Support as **in development**, but the app must not display an active Apply or Sponsor button or imply that funding is guaranteed.
