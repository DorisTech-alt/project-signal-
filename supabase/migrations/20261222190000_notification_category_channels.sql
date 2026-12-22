begin;

-- Include supported activity/reminder kinds and return kind to the Android
-- sender so each alert reaches its own user-facing channel.
alter table public.app_notifications
  drop constraint if exists app_notifications_kind_check;
alter table public.app_notifications
  add constraint app_notifications_kind_check
  check (kind in ('admin','chat','review','social','activity','reminder'));

create or replace function public.claim_push_batch()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  result jsonb;
begin
  update public.push_outbox
  set status='failed'
  where status='processing' and attempts>=5 and next_attempt_at<=now();

  with chosen as (
    select id
    from public.push_outbox
    where status in('pending','processing')
      and next_attempt_at<=now()
      and attempts<5
    order by next_attempt_at
    limit 10
    for update skip locked
  ),
  claimed as (
    update public.push_outbox o
    set status='processing',
        attempts=attempts+1,
        next_attempt_at=now()+interval '3 minutes'
    from chosen c
    where o.id=c.id
    returning o.id,o.notification_id,o.attempts
  )
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id',c.id,
      'notificationId',n.id,
      'userId',n.user_id,
      'attempts',c.attempts,
      'kind',n.kind
    )),
    '[]'::jsonb
  )
  into result
  from claimed c
  join public.app_notifications n on n.id=c.notification_id;

  return result;
end;
$$;

revoke all on function public.claim_push_batch() from public,anon,authenticated;
grant execute on function public.claim_push_batch() to service_role;

commit;
