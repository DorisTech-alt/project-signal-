-- Project Signal QA seed — idempotent sample content for visual testing.
--
-- Purpose: give every major screen (Messages, News, Services, Earn, Communities,
-- Needs, Notifications, Social, Sponsor Showcase, Payout) realistic Nigerian
-- sample content so the APK/web build can be visually QA-ed without creating
-- real purchases, listings or payouts.
--
-- Rules honoured by this file:
--   * Idempotent: every insert uses a fixed 7a000000-… UUID and
--     `on conflict do nothing/update`, so repeated runs never duplicate rows.
--     Relative timestamps (created_at offsets) are refreshed on re-run so
--     Today/Earlier grouping stays fresh.
--   * No production data is modified or deleted. No payout_requests rows are
--     created (no fake withdrawals) and no paid purchases are faked.
--   * Sample people use reserved .invalid email addresses and clearly fictional
--     names; no private personal data.
--   * Guard triggers are satisfied before use: creators have
--     `profiles.adult_verified_at`, the news author holds an approved reporter
--     application, and every creator stays below the per-day creation quota.
--   * The reward ledger row is insert-only (the ledger is append-only);
--     re-runs use `on conflict do nothing` because the ledger forbids updates.
--
-- Placeholders replaced by scripts/qa-seed.mjs (or by scripts/test-qa-seed.mjs):
--   __QA_USER_ID__            the QA account the user-scoped sample content
--                             (chats, notifications, follows, payout destination,
--                             community memberships) is attached to.
--   The two standalone photo-media marker lines at the end of this file are
--                             replaced with app_media inserts + bindings only
--                             when the seed script successfully uploaded the
--                             generated placeholder images to app-photos.

-- ---------------------------------------------------------------------------
-- 1. Sample accounts. auth.users inserts fire handle_new_auth_user(), which
--    creates the profile and requester role; profiles are then upserted.
-- ---------------------------------------------------------------------------
insert into auth.users(id,email,encrypted_password,raw_user_meta_data,email_confirmed_at)
values
 ('7a000000-0000-4000-8000-000000000001','wunmi.adeyemi.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Wunmi Adeyemi'),now()),
 ('7a000000-0000-4000-8000-000000000002','chinedu.okafor.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Chinedu Okafor'),now()),
 ('7a000000-0000-4000-8000-000000000003','aisha.bello.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Aisha Bello'),now()),
 ('7a000000-0000-4000-8000-000000000004','tunde.bakare.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Tunde Bakare'),now()),
 ('7a000000-0000-4000-8000-000000000005','ngozi.eze.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Ngozi Eze'),now()),
 ('7a000000-0000-4000-8000-000000000006','emeka.nwosu.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Emeka Nwosu'),now()),
 ('7a000000-0000-4000-8000-000000000007','folake.ogunleye.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Folake Ogunleye'),now()),
 ('7a000000-0000-4000-8000-000000000010','seun.adelesin.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Seun Adelesin'),now()),
 ('7a000000-0000-4000-8000-000000000011','musa.ibrahim.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Musa Ibrahim'),now()),
 ('7a000000-0000-4000-8000-000000000012','kelechi.obi.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Kelechi Obi'),now()),
 ('7a000000-0000-4000-8000-000000000013','amaka.obi.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Amaka Obi'),now()),
 ('7a000000-0000-4000-8000-000000000020','goke.enterprises.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Goke Enterprises'),now()),
 ('7a000000-0000-4000-8000-000000000021','grace.chapel.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Grace Chapel'),now()),
 ('7a000000-0000-4000-8000-000000000022','northstar.tech.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Northstar Tech'),now()),
 ('7a000000-0000-4000-8000-000000000030','bisi.alamuya.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Bisi Alamuya'),now()),
 ('7a000000-0000-4000-8000-000000000031','signal.earn.ops.qa@projectsignal.invalid','!',jsonb_build_object('display_name','Signal Earn Ops'),now()),
 ('7a000000-0000-4000-8000-000000000032','qa.review.desk.qa@projectsignal.invalid','!',jsonb_build_object('display_name','QA Review Desk'),now()),
 ('7a000000-0000-4000-8000-000000000040','qa.finance.desk.qa@projectsignal.invalid','!',jsonb_build_object('display_name','QA Finance Desk'),now())
on conflict (id) do update set email=excluded.email,raw_user_meta_data=excluded.raw_user_meta_data;

-- Content creators are adult-verified so the creation-quota guards accept them.
update public.profiles set
  display_name=coalesce(nullif(btrim(profiles.display_name),''),v.display_name),
  bio=v.bio,
  city=v.city,
  state_name=v.state_name,
  country='Nigeria',
  account_type=v.account_type,
  account_setup_completed=true,
  adult_verified_at=coalesce(adult_verified_at,now())
from (values
 ('7a000000-0000-4000-8000-000000000001','Wunmi Adeyemi','Dispatch rider in Lagos. Always happy to help a neighbour.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000002','Chinedu Okafor','Builder and tinkerer. Phones, laptops and everything in between.','Enugu','Enugu','regular'),
 ('7a000000-0000-4000-8000-000000000003','Aisha Bello','Final-year engineering student. Robotics club volunteer.','Kano','Kano','student'),
 ('7a000000-0000-4000-8000-000000000004','Tunde Bakare','Campus organiser and maths tutor around Yaba.','Lagos','Lagos','student'),
 ('7a000000-0000-4000-8000-000000000005','Ngozi Eze','Small-business owner. Food, events and community work.','Abeokuta','Ogun','regular'),
 ('7a000000-0000-4000-8000-000000000006','Emeka Nwosu','Electrician and weekend coding mentor.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000007','Folake Ogunleye','Small trader checking out Project Signal.','Ibadan','Oyo','regular'),
 ('7a000000-0000-4000-8000-000000000010','Seun Adelesin','Barber and fade specialist. Sharp lines, clean tools.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000011','Musa Ibrahim','Phone repair technician. Screens, batteries, software.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000012','Kelechi Obi','Dispatch rider and same-day delivery around Surulere.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000013','Amaka Obi','Wig maker and hair stylist. Quality units, honest care.','Ibadan','Oyo','regular'),
 ('7a000000-0000-4000-8000-000000000020','Goke Enterprises','Corporate giving arm supporting students.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000021','Grace Chapel','Community church supporting education in Lagos.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000022','Northstar Tech','Diaspora tech community funding engineering scholarships.','Toronto','Ontario','regular'),
 ('7a000000-0000-4000-8000-000000000030','Bisi Alamuya','Community reporter covering education and tech.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000031','Signal Earn Ops','QA sample sponsor for paid tasks.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000032','QA Review Desk','QA sample review desk.','Lagos','Lagos','regular'),
 ('7a000000-0000-4000-8000-000000000040','QA Finance Desk','QA sample finance reviewer.','Lagos','Lagos','regular')
) as v(id,display_name,bio,city,state_name,account_type)
where profiles.id=v.id::uuid;

insert into public.user_roles(user_id,role) values
 ('7a000000-0000-4000-8000-000000000010','provider'),
 ('7a000000-0000-4000-8000-000000000011','provider'),
 ('7a000000-0000-4000-8000-000000000012','provider'),
 ('7a000000-0000-4000-8000-000000000013','provider'),
 ('7a000000-0000-4000-8000-000000000030','news_reporter')
on conflict (user_id,role) do nothing;

-- The news seed author must hold an approved reporter application before the
-- submission guard accepts stories.
insert into public.news_reporter_applications(user_id,status,note,reviewed_by,reviewed_at)
values('7a000000-0000-4000-8000-000000000030','approved','QA sample reporter covering education and technology stories.','7a000000-0000-4000-8000-000000000032',now()-interval '30 days')
on conflict (user_id) do update set status='approved',reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;

-- Sample approved verifications so the listing and payout gates accept QA
-- content: providers hold artisan/trader approvals and the QA account holds an
-- individual approval. No real identity documents are seeded.
insert into public.kyc_applications(id,user_id,full_name,date_of_birth,category,occupation,state_claim,state_name,lga,status,submitted_at,reviewed_by,reviewed_at)
values
 ('7a000000-0000-4000-8000-000000000089','__QA_USER_ID__','QA Tester',date '1995-01-01','individual','QA sample account','origin','Lagos','Ikeja','approved',now()-interval '12 days','7a000000-0000-4000-8000-000000000032',now()-interval '11 days'),
 ('7a000000-0000-4000-8000-000000000090','7a000000-0000-4000-8000-000000000010','Seun Adelesin',date '1992-04-14','artisan','Barber and fade specialist','origin','Lagos','Ikeja','approved',now()-interval '16 days','7a000000-0000-4000-8000-000000000032',now()-interval '15 days'),
 ('7a000000-0000-4000-8000-000000000091','7a000000-0000-4000-8000-000000000011','Musa Ibrahim',date '1990-09-02','artisan','Phone repair technician','origin','Lagos','Ikeja','approved',now()-interval '16 days','7a000000-0000-4000-8000-000000000032',now()-interval '15 days'),
 ('7a000000-0000-4000-8000-000000000092','7a000000-0000-4000-8000-000000000012','Kelechi Obi',date '1996-02-21','artisan','Dispatch rider and delivery worker','origin','Lagos','Surulere','approved',now()-interval '13 days','7a000000-0000-4000-8000-000000000032',now()-interval '12 days'),
 ('7a000000-0000-4000-8000-000000000093','7a000000-0000-4000-8000-000000000013','Amaka Obi',date '1993-07-30','trader','Wig seller and hair stylist','origin','Oyo','Ibadan','approved',now()-interval '11 days','7a000000-0000-4000-8000-000000000032',now()-interval '10 days')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. News: one student-relevant and one regular published story.
-- ---------------------------------------------------------------------------
insert into public.news_submissions(id,author_id,proposed_title,body,source_url,category_key,status,audience,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000101',
  '7a000000-0000-4000-8000-000000000030',
  'LASU students receive 30 donated textbooks at Lagos campus',
  'QA sample story. Volunteers with Goke Enterprises delivered thirty introductory engineering textbooks to Lagos State University students this week. The donation covers first-year core courses, and the department expects the books to support group study through the semester. Student representatives said the materials will be catalogued and shared through the faculty library.',
  'https://signal.example.org/qa-sample/lasu-textbooks','Education','published','student',now()-interval '6 hours',now()-interval '4 hours'),
 ('7a000000-0000-4000-8000-000000000102',
  '7a000000-0000-4000-8000-000000000030',
  'Phone repair apprenticeship expands across Ikeja tech hubs',
  'QA sample story. A new apprenticeship cohort is training twenty young technicians in phone repair and software diagnostics at Ikeja workshops. Trainers say demand for affordable device repair continues to grow across Lagos, and graduates will be linked to local repair directories on completion of the program.',
  'https://signal.example.org/qa-sample/ikeja-repair-apprenticeship','Technology','published','regular',now()-interval '3 days',now()-interval '2 days')
on conflict (id) do update set body=excluded.body,status=excluded.status,audience=excluded.audience,created_at=excluded.created_at,updated_at=excluded.updated_at;

insert into public.news_articles(id,submission_id,title,body,category_key,source_url,status,published_by,published_at,updated_at,audience)
values
 ('7a000000-0000-4000-8000-000000000201',
  '7a000000-0000-4000-8000-000000000101',
  'LASU students receive 30 donated textbooks at Lagos campus',
  'QA sample story. Volunteers with Goke Enterprises delivered thirty introductory engineering textbooks to Lagos State University students this week. The donation covers first-year core courses, and the department expects the books to support group study through the semester. Student representatives said the materials will be catalogued and shared through the faculty library.',
  'Education','https://signal.example.org/qa-sample/lasu-textbooks','published','7a000000-0000-4000-8000-000000000032',now()-interval '4 hours',now()-interval '4 hours','student'),
 ('7a000000-0000-4000-8000-000000000202',
  '7a000000-0000-4000-8000-000000000102',
  'Phone repair apprenticeship expands across Ikeja tech hubs',
  'QA sample story. A new apprenticeship cohort is training twenty young technicians in phone repair and software diagnostics at Ikeja workshops. Trainers say demand for affordable device repair continues to grow across Lagos, and graduates will be linked to local repair directories on completion of the program.',
  'Technology','https://signal.example.org/qa-sample/ikeja-repair-apprenticeship','published','7a000000-0000-4000-8000-000000000032',now()-interval '2 days',now()-interval '2 days','regular')
on conflict (id) do update set body=excluded.body,status=excluded.status,audience=excluded.audience,published_at=excluded.published_at,updated_at=excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 3. Services: four approved provider listings across distinct categories.
--    service_listings has no image columns; the UI renders category icons.
-- ---------------------------------------------------------------------------
insert into public.service_listings(id,owner_id,business_name,category_key,description,broad_area,price_note,status,reviewed_by,reviewed_at,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000110',
  '7a000000-0000-4000-8000-000000000010','SharpFade Barbering','Personal services',
  'QA sample listing. Clean, sharp fades and haircut appointments seven days a week at Ikeja. Sanitised tools, flexible evening slots and student discounts on weekdays.',
  'Ikeja, Lagos','From ₦3,500 per cut','approved','7a000000-0000-4000-8000-000000000032',now()-interval '12 days',now()-interval '14 days',now()-interval '12 days'),
 ('7a000000-0000-4000-8000-000000000111',
  '7a000000-0000-4000-8000-000000000011','Ikeja Quick Fixes Phone Repair','Technology',
  'QA sample listing. Screen replacement, battery service and software repairs with honest pricing. Most screens fixed within the hour at the Allen Avenue workshop, with a 30-day workmanship warranty.',
  'Allen Avenue, Ikeja','From ₦15,000 screen replacement','approved','7a000000-0000-4000-8000-000000000032',now()-interval '10 days',now()-interval '12 days',now()-interval '10 days'),
 ('7a000000-0000-4000-8000-000000000112',
  '7a000000-0000-4000-8000-000000000012','SpeedyRide Dispatch & Deliveries','Transport',
  'QA sample listing. Same-day dispatch riders and parcel delivery around Surulere, Yaba and Ebute Metta. Careful handling, phone updates at pickup and delivery, and event-day bulk support.',
  'Surulere, Lagos','From ₦1,200 within Surulere','approved','7a000000-0000-4000-8000-000000000032',now()-interval '8 days',now()-interval '9 days',now()-interval '8 days'),
 ('7a000000-0000-4000-8000-000000000113',
  '7a000000-0000-4000-8000-000000000013','Amaka''s Wig Boutique','Personal services',
  'QA sample listing. Quality wigs, wig installation and hair styling at Bodija, Ibadan. Honest care instructions, lace fronts, glueless options and ready-to-wear units for events and everyday style.',
  'Bodija, Ibadan','From ₦8,000 ready-to-wear','approved','7a000000-0000-4000-8000-000000000032',now()-interval '6 days',now()-interval '7 days',now()-interval '6 days')
on conflict (id) do update set description=excluded.description,price_note=excluded.price_note,status=excluded.status,created_at=excluded.created_at,updated_at=excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 4. Earn: three published paid tasks, one approved application with reward
--    history for the QA account, and a verified payout destination.
--    No payout_requests rows are seeded — withdrawals are never faked.
-- ---------------------------------------------------------------------------
insert into public.earning_campaigns(id,sponsor_id,title,description,campaign_type,eligibility,evidence_instructions,reward_kobo,max_participants,budget_kobo,funded_kobo,funding_status,funding_reference,status,starts_at,ends_at,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000120',
  '7a000000-0000-4000-8000-000000000031',
  'Nigeria Consumer Habits Survey (QA sample)',
  'A short survey of about 15 minutes on everyday spending habits of households in Lagos and Ibadan. Responses are anonymous and feed a market research summary only. QA sample task for visual testing.',
  'survey',
  'Adults 18+ living in Nigeria with a smartphone and regular internet access.',
  'Complete every question, then submit the confirmation code shown at the end of the survey.',
  250000,50,12500000,12500000,'confirmed','qa-seed-campaign-survey-01','published',now()-interval '2 days',now()+interval '30 days',now()-interval '3 days',now()-interval '3 days'),
 ('7a000000-0000-4000-8000-000000000121',
  '7a000000-0000-4000-8000-000000000031',
  'Mobile Money App Usability Test (QA sample)',
  'Test a prototype mobile money transfer app and share feedback on the transfer flow, balance screen and error messages. QA sample task for visual testing; no real money moves.',
  'app_test',
  'Adults 18+ in Nigeria who use mobile banking at least once a week.',
  'Record a short screen walkthrough and answer the follow-up questions about confusing steps.',
  400000,20,8000000,8000000,'confirmed','qa-seed-campaign-apptest-01','published',now()-interval '1 day',now()+interval '21 days',now()-interval '2 days',now()-interval '2 days'),
 ('7a000000-0000-4000-8000-000000000122',
  '7a000000-0000-4000-8000-000000000031',
  'Website Checkout Flow Test (QA sample)',
  'Try the new checkout flow on a sample e-commerce site and report confusing steps, slow pages or error messages you meet. QA sample task for visual testing.',
  'website_test',
  'Adults 18+ in Nigeria with access to a desktop or mobile browser.',
  'Submit the checklist of steps you completed and any error messages you saw along the way.',
  150000,30,4500000,4500000,'confirmed','qa-seed-campaign-website-01','published',now()-interval '5 days',now()+interval '14 days',now()-interval '6 days',now()-interval '6 days')
on conflict (id) do update set description=excluded.description,status=excluded.status,created_at=excluded.created_at,updated_at=excluded.updated_at;

-- QA account reward history: one approved application and one reward entry.
-- The ledger is append-only, so re-runs must not attempt an update.
insert into public.campaign_applications(id,campaign_id,user_id,status,adult_attested_at,evidence_text,reviewed_by,reviewed_at,applied_at,submitted_at)
values('7a000000-0000-4000-8000-000000000130','7a000000-0000-4000-8000-000000000120','__QA_USER_ID__','approved',now()-interval '6 days','QA sample: completed the survey and attached the confirmation code.','7a000000-0000-4000-8000-000000000032',now()-interval '5 days',now()-interval '6 days',now()-interval '5 days')
on conflict (id) do nothing;

insert into public.reward_ledger(id,user_id,application_id,entry_type,amount_kobo,currency,reference,note,actor_id,created_at)
values('7a000000-0000-4000-8000-000000000140','__QA_USER_ID__','7a000000-0000-4000-8000-000000000130','reward_approved',250000,'NGN','reward:7a000000-0000-4000-8000-000000000130','QA sample approved survey reward. No payout has been requested or sent.','7a000000-0000-4000-8000-000000000032',now()-interval '4 days')
on conflict (id) do nothing;

-- Payout destination: a verified sample Nigerian bank account so the payout UI
-- lists a destination. The pending → verified transition remains a finance
-- action (record_account_verification); nothing here fakes a withdrawal.
insert into public.payout_destinations(id,user_id,provider_ref,masked_label,status,verified_by,verified_at,created_at,updated_at)
values('7a000000-0000-4000-8000-000000000150','__QA_USER_ID__','qa-seed-gtb-destination-0001','Guaranty Trust Bank (QA sample) ending 0001','verified','7a000000-0000-4000-8000-000000000040',now()-interval '9 days',now()-interval '10 days',now()-interval '9 days')
on conflict (id) do update set masked_label=excluded.masked_label,status=excluded.status,verified_by=excluded.verified_by,verified_at=excluded.verified_at;

-- ---------------------------------------------------------------------------
-- 5. Needs & proposals: two published privacy-gated summaries (five distinct
--    signal accounts each) plus one approved provider proposal.
--    Demand signals are inserted before the group is published because the
--    count trigger resets publication on every membership change.
-- ---------------------------------------------------------------------------
insert into public.need_groups(id,category_key,broad_area_label,internal_label,status)
values
 ('7a000000-0000-4000-8000-000000000160','Repairs and services','Ikeja, Lagos','QA sample repairs group','draft'),
 ('7a000000-0000-4000-8000-000000000161','Learning and skills','Yaba, Lagos','QA sample learning group','draft')
on conflict (id) do update set category_key=excluded.category_key,broad_area_label=excluded.broad_area_label,internal_label=excluded.internal_label;

insert into public.needs(id,author_id,title,description,broad_area_label,category_key,frequency,budget_min_kobo,budget_max_kobo,timing,status,adult_attested_at,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000170',
  '7a000000-0000-4000-8000-000000000001',
  'Help finding honest phone repairers nearby',
  'Phone screens crack often around Ikeja and repairs are pricey. Many of us would welcome help finding honest repairers nearby with fair prices.',
  'Ikeja, Lagos','Repairs and services','Often',500000,1500000,'Within a week','approved',now()-interval '20 days',now()-interval '20 days',now()-interval '18 days'),
 ('7a000000-0000-4000-8000-000000000171',
  '7a000000-0000-4000-8000-000000000003',
  'Weekend maths and coding tutoring around Yaba',
  'Students around Yaba struggle to find affordable weekend tutoring for maths and coding basics before exams.',
  'Yaba, Lagos','Learning and skills','Sometimes',200000,800000,'Within a month','approved',now()-interval '15 days',now()-interval '15 days',now()-interval '13 days')
on conflict (id) do update set title=excluded.title,description=excluded.description,status=excluded.status,updated_at=excluded.updated_at;

insert into public.demand_signals(id,group_id,user_id,signal_level)
values
 ('7a000000-0000-4000-8000-000000000180','7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000001','likely'),
 ('7a000000-0000-4000-8000-000000000181','7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000002','likely'),
 ('7a000000-0000-4000-8000-000000000182','7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000003','curious'),
 ('7a000000-0000-4000-8000-000000000183','7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000004','likely'),
 ('7a000000-0000-4000-8000-000000000184','7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000005','terms_review'),
 ('7a000000-0000-4000-8000-000000000185','7a000000-0000-4000-8000-000000000161','7a000000-0000-4000-8000-000000000002','likely'),
 ('7a000000-0000-4000-8000-000000000186','7a000000-0000-4000-8000-000000000161','7a000000-0000-4000-8000-000000000003','likely'),
 ('7a000000-0000-4000-8000-000000000187','7a000000-0000-4000-8000-000000000161','7a000000-0000-4000-8000-000000000004','curious'),
 ('7a000000-0000-4000-8000-000000000188','7a000000-0000-4000-8000-000000000161','7a000000-0000-4000-8000-000000000005','likely'),
 ('7a000000-0000-4000-8000-000000000189','7a000000-0000-4000-8000-000000000161','7a000000-0000-4000-8000-000000000006','curious')
on conflict (group_id,user_id) do nothing;

-- Publication decision happens after the unique people count is stable.
update public.need_groups
set status='published',context_reidentification_passed=true,updated_at=now()
where id in ('7a000000-0000-4000-8000-000000000160','7a000000-0000-4000-8000-000000000161');

insert into public.public_need_summaries(id,group_id,summary_text,published_at)
values
 ('7a000000-0000-4000-8000-000000000190','7a000000-0000-4000-8000-000000000160','Several people in Ikeja are looking for affordable, honest phone and appliance repair help nearby.',now()-interval '1 day'),
 ('7a000000-0000-4000-8000-000000000191','7a000000-0000-4000-8000-000000000161','Students around Yaba want flexible weekend tutoring for maths and coding basics.',now()-interval '2 days')
on conflict (id) do update set published_at=excluded.published_at;

insert into public.provider_profiles(id,owner_id,business_label,service_description,capacity_statement,status,created_at,updated_at)
values('7a000000-0000-4000-8000-000000000192','7a000000-0000-4000-8000-000000000011','Ikeja Quick Fixes','Phone screen replacement, battery service and software repairs with honest pricing and quick turnaround.','Serves about ten customers per day at the Allen Avenue workshop.','approved',now()-interval '12 days',now()-interval '12 days')
on conflict (id) do update set service_description=excluded.service_description,status=excluded.status;

insert into public.proposals(id,provider_id,group_id,title,price_amount_kobo,inclusions,exclusions,availability,capacity,cancellation_refund_terms,check_disclosure,expires_at,terms_version,status,created_at,updated_at)
values('7a000000-0000-4000-8000-000000000195','7a000000-0000-4000-8000-000000000192','7a000000-0000-4000-8000-000000000160','Phone screen replacement and battery service',1500000,'Original-grade screen, labour and a 30-day workmanship warranty.','Water-damage boards and back glass replacements.','Weekdays 9am-6pm and Saturdays till 3pm.','Up to six devices per day.','Full refund before work starts; 50% refund after diagnosis.','Prices vary by model; confirm the quote before starting.',now()+interval '21 days',1,'approved',now()-interval '2 days',now()-interval '1 day')
on conflict (id) do update set price_amount_kobo=excluded.price_amount_kobo,status=excluded.status,expires_at=excluded.expires_at,updated_at=excluded.updated_at;

insert into public.public_proposals(id,public_summary_id,provider_label,title,price_amount_kobo,price_currency,inclusions,exclusions,availability,capacity,cancellation_refund_terms,check_disclosure,expires_at,terms_version,published_at)
values('7a000000-0000-4000-8000-000000000195','7a000000-0000-4000-8000-000000000190','Ikeja Quick Fixes','Phone screen replacement and battery service',1500000,'NGN','Original-grade screen, labour and a 30-day workmanship warranty.','Water-damage boards and back glass replacements.','Weekdays 9am-6pm and Saturdays till 3pm.','Up to six devices per day.','Full refund before work starts; 50% refund after diagnosis.','Prices vary by model; confirm the quote before starting.',now()+interval '21 days',1,now()-interval '12 hours')
on conflict (id) do update set provider_label=excluded.provider_label,expires_at=excluded.expires_at,published_at=excluded.published_at;

-- ---------------------------------------------------------------------------
-- 6. Communities: the QA account joins one open group, one work-verified group
--    and the developers group; sample posts and group chat messages fill them.
--    Group covers use the approved frontend category icons/visuals fallbacks.
-- ---------------------------------------------------------------------------
insert into public.community_memberships(community_id,user_id,status,rules_version,joined_at,updated_at)
select id,'__QA_USER_ID__','active',1,now()-(v.days||' days')::interval,now()
from public.communities, (values ('student-groups',20),('food-sellers',10),('developers',5)) as v(slug,days)
where communities.slug=v.slug
on conflict (community_id,user_id) do nothing;

insert into public.community_posts(id,community_id,author_id,body,created_at)
select v.post_id::uuid, c.id, v.author_id::uuid, v.body, v.created_at
from public.communities c, (values
 ('7a000000-0000-4000-8000-000000000200','student-groups','7a000000-0000-4000-8000-000000000003','Mid-semester study group this Saturday at the library. Bring your past questions and lunch.',now()-interval '6 hours'),
 ('7a000000-0000-4000-8000-000000000201','student-groups','7a000000-0000-4000-8000-000000000005','Anyone selling a calculator for exams? Mine broke just before mock week.',now()-interval '1 day'),
 ('7a000000-0000-4000-8000-000000000202','food-sellers','7a000000-0000-4000-8000-000000000005','Jollof rice and small chops for weekend events. Pre-order by Friday for Saturday pickup.',now()-interval '2 days'),
 ('7a000000-0000-4000-8000-000000000203','developers','7a000000-0000-4000-8000-000000000002','QA sample discussion: CI pipelines for Capacitor Android builds this week. Share what works for you.',now()-interval '3 days')
) as v(post_id,slug,author_id,body,created_at)
where c.slug=v.slug
on conflict (id) do update set body=excluded.body,created_at=excluded.created_at;

insert into public.chat_messages(id,community_id,sender_id,body,client_id,created_at)
select v.message_id::uuid, c.id, v.sender_id::uuid, v.body, v.message_id::uuid, v.created_at
from public.communities c, (values
 ('7a000000-0000-4000-8000-000000000210','student-groups','7a000000-0000-4000-8000-000000000003','Welcome new members! Introduce yourself here and share what you are studying.',now()-interval '2 days'),
 ('7a000000-0000-4000-8000-000000000211','student-groups','7a000000-0000-4000-8000-000000000004','Thanks! Excited to join the study group this semester.',now()-interval '1 day')
) as v(message_id,slug,sender_id,body,created_at)
where c.slug=v.slug
on conflict (id) do update set body=excluded.body,created_at=excluded.created_at;

-- ---------------------------------------------------------------------------
-- 7. Messages for the QA account: one accepted private chat with history, one
--    pending request (Accept / Decline UI) and the group chat above.
-- ---------------------------------------------------------------------------
insert into public.chat_threads(id,requester_id,recipient_id,status,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000260','7a000000-0000-4000-8000-000000000001','__QA_USER_ID__','accepted',now()-interval '5 hours',now()-interval '3 hours'),
 ('7a000000-0000-4000-8000-000000000261','7a000000-0000-4000-8000-000000000007','__QA_USER_ID__','requested',now()-interval '1 day',now()-interval '1 day')
on conflict (id) do update set requester_id=excluded.requester_id,recipient_id=excluded.recipient_id,status=excluded.status,updated_at=excluded.updated_at;

insert into public.chat_messages(id,thread_id,sender_id,body,created_at,client_id)
values
 ('7a000000-0000-4000-8000-000000000220','7a000000-0000-4000-8000-000000000260','7a000000-0000-4000-8000-000000000001','Hi! Thanks for helping with the community page yesterday.',now()-interval '5 hours','7a000000-0000-4000-8000-000000000220'),
 ('7a000000-0000-4000-8000-000000000221','7a000000-0000-4000-8000-000000000260','__QA_USER_ID__','No wahala! Glad I could be useful.',now()-interval '4 hours','7a000000-0000-4000-8000-000000000221'),
 ('7a000000-0000-4000-8000-000000000222','7a000000-0000-4000-8000-000000000260','7a000000-0000-4000-8000-000000000001','The students loved it. Are you coming to the next meetup?',now()-interval '90 minutes','7a000000-0000-4000-8000-000000000222'),
 ('7a000000-0000-4000-8000-000000000223','7a000000-0000-4000-8000-000000000260','__QA_USER_ID__','Yes, I will be there. Send the details.',now()-interval '3 hours','7a000000-0000-4000-8000-000000000223'),
 ('7a000000-0000-4000-8000-000000000224','7a000000-0000-4000-8000-000000000261','7a000000-0000-4000-8000-000000000007','Hello! I saw your post about phone repair. Can you help me with a cracked screen?',now()-interval '1 day','7a000000-0000-4000-8000-000000000224')
on conflict (id) do update set sender_id=excluded.sender_id,body=excluded.body,created_at=excluded.created_at;

-- ---------------------------------------------------------------------------
-- 8. Social: sample posts, likes, a comment thread and two-way follows so
--    Discover, Following, Followers and post actions all have content.
-- ---------------------------------------------------------------------------
insert into public.social_posts(id,author_id,body,status,created_at)
values
 ('7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000001','Finished my first dispatch run around Lagos. Small steps, big dreams.',  'published',now()-interval '5 hours'),
 ('7a000000-0000-4000-8000-000000000301','7a000000-0000-4000-8000-000000000003','Engineering students of UNILAG: the robotics club is recruiting for the new session. Skill up and build something Nigerian.','published',now()-interval '1 day'),
 ('7a000000-0000-4000-8000-000000000302','7a000000-0000-4000-8000-000000000002','Fixed a cracked screen at Allen Avenue in under an hour. Honest prices, quick work.','published',now()-interval '2 days')
on conflict (id) do update set body=excluded.body,status=excluded.status,created_at=excluded.created_at;

insert into public.social_post_likes(post_id,user_id)
values
 ('7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000002'),
 ('7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000003'),
 ('7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000004'),
 ('7a000000-0000-4000-8000-000000000301','7a000000-0000-4000-8000-000000000001'),
 ('7a000000-0000-4000-8000-000000000301','7a000000-0000-4000-8000-000000000005'),
 ('7a000000-0000-4000-8000-000000000302','7a000000-0000-4000-8000-000000000001')
on conflict (post_id,user_id) do nothing;

insert into public.social_comments(id,post_id,author_id,body,parent_id,created_at)
values
 ('7a000000-0000-4000-8000-000000000310','7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000002','How much do dispatch riders charge for short trips within Lagos?',null,now()-interval '4 hours'),
 ('7a000000-0000-4000-8000-000000000311','7a000000-0000-4000-8000-000000000300','7a000000-0000-4000-8000-000000000001','It depends on distance. Around ₦1,200 for short trips inside Surulere.','7a000000-0000-4000-8000-000000000310',now()-interval '3 hours'),
 ('7a000000-0000-4000-8000-000000000312','7a000000-0000-4000-8000-000000000301','7a000000-0000-4000-8000-000000000004','Count me in! I will bring a friend from the maths club.',null,now()-interval '20 hours')
on conflict (id) do update set body=excluded.body,created_at=excluded.created_at;

insert into public.social_follows(follower_id,followed_id,created_at)
values
 ('__QA_USER_ID__','7a000000-0000-4000-8000-000000000001',now()-interval '30 days'),
 ('__QA_USER_ID__','7a000000-0000-4000-8000-000000000003',now()-interval '25 days'),
 ('__QA_USER_ID__','7a000000-0000-4000-8000-000000000010',now()-interval '15 days'),
 ('7a000000-0000-4000-8000-000000000001','__QA_USER_ID__',now()-interval '20 days'),
 ('7a000000-0000-4000-8000-000000000002','__QA_USER_ID__',now()-interval '18 days'),
 ('7a000000-0000-4000-8000-000000000003','__QA_USER_ID__',now()-interval '12 days'),
 ('7a000000-0000-4000-8000-000000000005','__QA_USER_ID__',now()-interval '8 days')
on conflict (follower_id,followed_id) do nothing;

-- ---------------------------------------------------------------------------
-- 9. Notifications: grouped into Today and Earlier with relative times.
--    Insert-on-conflict-do-nothing keeps the push outbox from duplicating.
-- ---------------------------------------------------------------------------
insert into public.app_notifications(id,user_id,actor_id,title,body,kind,target_type,target_id,read_at,created_at)
values
 ('7a000000-0000-4000-8000-000000000230','__QA_USER_ID__','7a000000-0000-4000-8000-000000000032','Verification update','Your identity verification is approved.','review',null,null,null,now()-interval '2 hours'),
 ('7a000000-0000-4000-8000-000000000231','__QA_USER_ID__','7a000000-0000-4000-8000-000000000001','Messages','Wunmi Adeyemi sent you a message.','chat',null,null,null,now()-interval '3 hours'),
 ('7a000000-0000-4000-8000-000000000232','__QA_USER_ID__','7a000000-0000-4000-8000-000000000003','New reply','Aisha Bello replied in Student Groups.','social',null,null,now()-interval '20 hours',now()-interval '1 day'),
 ('7a000000-0000-4000-8000-000000000233','__QA_USER_ID__','7a000000-0000-4000-8000-000000000020','Sponsor update','Goke Enterprises fulfilled its textbook donation for LASU students.','admin',null,null,now()-interval '2 days',now()-interval '3 days')
-- Notifications follow the current --email on re-runs. Updating the row never
-- re-fires the insert-only push outbox trigger, so no duplicate pushes queue.
on conflict (id) do update set user_id=excluded.user_id,title=excluded.title,body=excluded.body,kind=excluded.kind,read_at=excluded.read_at,created_at=excluded.created_at;

-- ---------------------------------------------------------------------------
-- 10. Sponsor showcase: three verified contributions across company, church
--     and international types. Northstar uses USD minor units because the
--     currency check allows only NGN, USD, GBP and EUR (CAD is not supported).
-- ---------------------------------------------------------------------------
insert into public.sponsor_profiles(user_id,organisation_name,benefactor_type,title_role,country,state_town,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000020','Goke Enterprises','Company','Corporate Affairs','Nigeria','Lagos',now()-interval '40 days',now()-interval '40 days'),
 ('7a000000-0000-4000-8000-000000000021','Grace Chapel','Church','Community Outreach','Nigeria','Lagos',now()-interval '40 days',now()-interval '40 days'),
 ('7a000000-0000-4000-8000-000000000022','Northstar Tech','International','Diaspora Programs','Canada','Toronto',now()-interval '40 days',now()-interval '40 days')
on conflict (user_id) do update set organisation_name=excluded.organisation_name,benefactor_type=excluded.benefactor_type,title_role=excluded.title_role,country=excluded.country,state_town=excluded.state_town;

insert into public.sponsor_requests(id,sponsor_id,item_title,quantity,institution_name,state_name,category,support_type,target_country,currency,estimated_value_kobo,note,status,reviewed_by,reviewed_at,fulfilled_at,published_at,created_at,updated_at)
values
 ('7a000000-0000-4000-8000-000000000240',
  '7a000000-0000-4000-8000-000000000020','Textbooks for LASU students','30 units','Lagos State University','Lagos','Books and supplies','Textbooks','Nigeria','NGN',7000000,
  'QA sample showcase entry. No real contribution was made.','fulfilled','7a000000-0000-4000-8000-000000000032',now()-interval '8 days',now()-interval '6 days',now()-interval '6 days',now()-interval '9 days',now()-interval '6 days'),
 ('7a000000-0000-4000-8000-000000000241',
  '7a000000-0000-4000-8000-000000000021','School fees support for UNILAG students','15 students','University of Lagos','Lagos','Learning support','Fees','Nigeria','NGN',15000000,
  'QA sample showcase entry. No real contribution was made.','fulfilled','7a000000-0000-4000-8000-000000000032',now()-interval '14 days',now()-interval '10 days',now()-interval '10 days',now()-interval '15 days',now()-interval '10 days'),
 ('7a000000-0000-4000-8000-000000000242',
  '7a000000-0000-4000-8000-000000000022','Engineering scholarships for Nigerian students','4 scholarships','Partner universities across Nigeria','Lagos','Learning support','Scholarship','Nigeria','USD',200000,
  'QA sample showcase entry valued at USD 2,000.00 (CAD is not a supported showcase currency). No real contribution was made.','fulfilled','7a000000-0000-4000-8000-000000000032',now()-interval '22 days',now()-interval '18 days',now()-interval '18 days',now()-interval '25 days',now()-interval '18 days')
on conflict (id) do update set item_title=excluded.item_title,quantity=excluded.quantity,estimated_value_kobo=excluded.estimated_value_kobo,status=excluded.status,fulfilled_at=excluded.fulfilled_at,published_at=excluded.published_at,updated_at=excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 11. One idempotent audit event records that the QA seed was applied.
-- ---------------------------------------------------------------------------
insert into public.audit_events(id,actor_user_id,action,target_type,target_id,metadata)
values('7a000000-0000-4000-8000-000000000330',null,'qa_seed_applied','qa_seed',null,jsonb_build_object('source','qa_seed','note','Idempotent QA sample content for visual testing.'))
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 12. Optional photo media. scripts/qa-seed.mjs replaces these markers with
--     app_media inserts and bindings only when it uploaded the generated
--     placeholder images to the private app-photos bucket. Without an upload
--     the seeded posts and stories stay text-only.
-- __QA_MEDIA_SOCIAL__
-- __QA_MEDIA_NEWS__