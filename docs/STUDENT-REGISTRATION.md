# Student registration — phase 1

Sign-up records a `regular` or `student` account classification. The classification is descriptive only: both account types receive the ordinary requester role, and choosing a school does not verify academic eligibility, adult identity, or seller status.

Student sign-up can select an approved university or polytechnic from the public institution directory. If no directory entry matches, the student can enter a school name; this is stored as `not_listed`, not as an approved institution. `None (no institution)` is also available. Student academic status begins at `not_submitted` and cannot be changed by the account owner. Regular registrations do not create a student profile.

The directory is maintained in `institutions` and `institution_campuses`. Only active, approved institutions and their active campuses are public. Browser roles have read-only access; catalog changes require the service role. Each institution should include its official register URL and the date the source was checked. Do not mark an institution approved based only on a user-entered name.

The official NUC and NBTE registers could not be reached while preparing this phase, so the migration intentionally does not seed an unverifiable list. Until reviewed register data is loaded through the guarded backend update process, students can enter their institution as unlisted or choose None.

The next phase adds private academic applications and a staff-only review queue. It collects course, level, campus, date of birth and guardian consent for under-18 applicants, plus three private photos: student ID, school evidence and portrait. Academic approval is independent of adult identity KYC and seller approval; it does not set `adult_verified_at`.

Student KYC, KYC funding, scholarships, and seller applications remain separate future phases.
