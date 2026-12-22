alter table public.account_verification_events
  drop constraint if exists account_verification_events_user_id_fkey,
  add constraint account_verification_events_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.pilot_outcomes
  drop constraint if exists pilot_outcomes_reporter_id_fkey,
  add constraint pilot_outcomes_reporter_id_fkey
    foreign key (reporter_id) references auth.users(id) on delete cascade;
