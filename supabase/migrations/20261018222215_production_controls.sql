begin;
create schema if not exists app_private;
revoke all on schema app_private from public,anon,authenticated;
grant usage on schema app_private to authenticated,service_role;
alter default privileges in schema app_private revoke all on tables from public,anon,authenticated;
alter default privileges in schema app_private revoke execute on functions from public,anon,authenticated;

-- RLS predicates need execution rights but are not exposed as Data API RPCs.
alter function public.has_role(text) set schema app_private;
alter function public.community_is_published(uuid) set schema app_private;
alter function public.accounts_are_blocked(uuid) set schema app_private;
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
   execute 'revoke all on function public.rls_auto_enable() from public,anon,authenticated';
 end if;
end $$;

create table app_private.api_buckets (
 subject text not null check(char_length(subject) between 1 and 120),
 scope text not null check(char_length(scope) between 1 and 100),
 tokens double precision not null check(tokens>=0),
 updated_at timestamptz not null,
 primary key(subject,scope)
);
alter table app_private.api_buckets enable row level security;
revoke all on app_private.api_buckets from public,anon,authenticated;
create index api_buckets_expiry_idx on app_private.api_buckets(updated_at);

create or replace function public.consume_api_limit(p_subject text,p_scope text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_capacity integer; v_period integer; v_tokens double precision; v_updated timestamptz; v_now timestamptz:=clock_timestamp(); v_retry integer;
begin
 if random()<0.01 then
  delete from app_private.api_buckets where ctid in (select ctid from app_private.api_buckets where updated_at<now()-interval '7 days' limit 100 for update skip locked);
 end if;
 if p_subject is null or char_length(p_subject) not between 1 and 120 or p_scope is null or char_length(p_scope)>100 then raise exception 'invalid_limit_key' using errcode='22023'; end if;
 case p_scope
  when 'api:user' then v_capacity:=120;v_period:=60;
  when 'api:write' then v_capacity:=30;v_period:=60;
  when 'api:admin' then v_capacity:=60;v_period:=60;
  when 'feed:public' then v_capacity:=6000;v_period:=60;
  when 'feed:visitor' then v_capacity:=120;v_period:=60;
  when 'product:create_service_listing' then v_capacity:=5;v_period:=3600;
  when 'product:submit_news' then v_capacity:=5;v_period:=86400;
  when 'product:create_campaign' then v_capacity:=5;v_period:=86400;
  when 'product:request_payout' then v_capacity:=5;v_period:=3600;
  when 'product:create_community_post' then v_capacity:=10;v_period:=3600;
  when 'product:send_service_message' then v_capacity:=30;v_period:=60;
  else v_capacity:=30;v_period:=60;
 end case;
 insert into app_private.api_buckets(subject,scope,tokens,updated_at) values(p_subject,p_scope,v_capacity,v_now) on conflict do nothing;
 select tokens,updated_at into v_tokens,v_updated from app_private.api_buckets where subject=p_subject and scope=p_scope for update;
 v_now:=greatest(v_updated,clock_timestamp());
 v_tokens:=least(v_capacity::double precision,v_tokens+greatest(0,extract(epoch from v_now-v_updated))*v_capacity/v_period);
 if v_tokens<1 then
  v_retry:=greatest(1,ceil((1-v_tokens)*v_period/v_capacity)::integer);
  update app_private.api_buckets set tokens=v_tokens,updated_at=v_now where subject=p_subject and scope=p_scope;
  return jsonb_build_object('allowed',false,'retry_after',v_retry,'remaining',0);
 end if;
 update app_private.api_buckets set tokens=v_tokens-1,updated_at=v_now where subject=p_subject and scope=p_scope;
 return jsonb_build_object('allowed',true,'retry_after',0,'remaining',floor(v_tokens-1)::integer);
end; $$;
revoke all on function public.consume_api_limit(text,text) from public,anon,authenticated;
grant execute on function public.consume_api_limit(text,text) to service_role;

create table public.account_restrictions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 suspended boolean not null default false,
 reason text not null check(char_length(btrim(reason)) between 5 and 1000),
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 updated_at timestamptz not null default now()
);
alter table public.account_restrictions enable row level security;
revoke all on public.account_restrictions from public,anon,authenticated;
grant all on public.account_restrictions to service_role;

create or replace function public.get_api_access(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_roles jsonb;
begin
 if not exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.id=p_session_id and s.user_id=p_user_id and (s.not_after is null or s.not_after>now())
  and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
  return jsonb_build_object('active',false,'reason','session');
 end if;
 if exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then
  return jsonb_build_object('active',false,'reason','suspended');
 end if;
 select coalesce(jsonb_agg(role),'[]') into v_roles from public.user_roles where user_id=p_user_id;
 return jsonb_build_object('active',true,'roles',v_roles);
end; $$;
revoke all on function public.get_api_access(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_api_access(uuid,uuid) to service_role;

-- Public projections are service-only, security-invoker views. Public clients
-- use the rate-limited feed endpoint and never receive grants on source tables.
do $$ declare v text;begin
 foreach v in array array['need_summary_feed','public_proposal_feed','service_listing_feed','service_review_feed','community_directory','community_post_feed','news_feed','funded_campaign_feed','crypto_campaign_feed'] loop
  execute format('alter view public.%I set (security_invoker=true)',v);
  execute format('revoke all on public.%I from public,anon,authenticated',v);
  execute format('grant select on public.%I to service_role',v);
 end loop;
end $$;

create or replace function public.read_app_feed(p_feed text,p_user_id uuid default null,p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order text;v_result jsonb;v_previous text:=current_setting('request.jwt.claim.sub',true);v_limit integer:=greatest(1,least(coalesce(p_limit,50),100));
begin
 case p_feed
 when 'need_summary_feed' then v_order:='published_at';
 when 'public_proposal_feed' then v_order:='published_at';
 when 'service_listing_feed' then v_order:='created_at';
 when 'service_review_feed' then v_order:='created_at';
 when 'community_directory' then v_order:='created_at';
 when 'community_post_feed' then v_order:='created_at';
 when 'news_feed' then v_order:='published_at';
 when 'funded_campaign_feed' then v_order:='ends_at';
 when 'crypto_campaign_feed' then v_order:='reviewed_at';
 else raise exception 'unknown_feed' using errcode='22023'; end case;
 if p_feed in ('community_post_feed','funded_campaign_feed') and p_user_id is null then raise exception 'sign_in_required' using errcode='42501'; end if;
 if p_user_id is not null and exists(select 1 from public.account_restrictions where user_id=p_user_id and suspended) then raise exception 'account_suspended' using errcode='42501';end if;
 perform set_config('request.jwt.claim.sub',coalesce(p_user_id::text,''),true);
 execute format('select coalesce(jsonb_agg(to_jsonb(q)),''[]''::jsonb) from (select * from public.%I order by %I desc,id desc limit $1) q',p_feed,v_order) into v_result using v_limit;
 perform set_config('request.jwt.claim.sub',coalesce(v_previous,''),true);
 return v_result;
end; $$;
revoke all on function public.read_app_feed(text,uuid,integer) from public,anon,authenticated;
grant execute on function public.read_app_feed(text,uuid,integer) to service_role;

-- Reviewed service feedback must disappear with withdrawn or suspended listings.
create or replace view public.service_review_feed with (security_barrier=true,security_invoker=true) as
 select r.id,r.listing_id,r.rating,r.review_text,r.created_at from public.service_reviews r
 join public.service_listings l on l.id=r.listing_id where r.status='published' and l.status='approved'
 and not app_private.accounts_are_blocked(r.reviewer_id) and not app_private.accounts_are_blocked(l.owner_id);
-- This predicate must work in a service-only feed with no signed-in viewer.
-- Anonymous browsing has no block relationship; signed-in requests set auth.uid().

alter table public.privacy_requests add column decision_reason text check(decision_reason is null or char_length(btrim(decision_reason)) between 5 and 1000);
alter table public.privacy_requests add column reviewed_by uuid references auth.users(id) on delete set null;
alter table public.privacy_requests add column fulfilled_reference text check(fulfilled_reference is null or char_length(btrim(fulfilled_reference)) between 8 and 240);

create or replace function public.review_privacy_request(p_actor_id uuid,p_request_id uuid,p_status text,p_reason text,p_reference text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_request public.privacy_requests%rowtype;
begin
 if not(public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'support')) then raise exception 'support_role_required' using errcode='42501';end if;
 if p_status is null or p_status not in ('reviewing','completed','declined_with_reason') or p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then raise exception 'invalid_privacy_decision' using errcode='22023';end if;
 select * into v_request from public.privacy_requests where id=p_request_id for update;
 if not found or v_request.status not in ('received','reviewing') then raise exception 'request_not_reviewable' using errcode='P0002';end if;
 if v_request.user_id=p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501';end if;
 if p_status='completed' and (v_request.status<>'reviewing' or p_reference is null or char_length(btrim(p_reference)) not between 8 and 240) then raise exception 'fulfilment_reference_required' using errcode='22023';end if;
 update public.privacy_requests set status=p_status,decision_reason=btrim(p_reason),reviewed_by=p_actor_id,fulfilled_reference=p_reference where id=p_request_id;
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'privacy_request_reviewed','privacy_request',p_request_id,jsonb_build_object('status',p_status,'reason',btrim(p_reason),'reference',p_reference));
 return jsonb_build_object('id',p_request_id,'status',p_status);
end; $$;
revoke all on function public.review_privacy_request(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.review_privacy_request(uuid,uuid,text,text,text) to service_role;

create or replace function public.manage_account_access(p_actor_id uuid,p_user_id uuid,p_role text,p_grant boolean,p_suspend boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.service_user_has_role(p_actor_id,'admin') then raise exception 'admin_role_required' using errcode='42501';end if;
 if p_actor_id=p_user_id then raise exception 'self_management_prohibited' using errcode='42501';end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 5 and 1000 then raise exception 'reason_required' using errcode='22023';end if;
 perform 1 from auth.users where id=p_user_id for update;if not found then raise exception 'user_not_found' using errcode='P0002';end if;
 if p_role is not null then
  if p_role not in ('provider','moderator','editor','community_moderator','campaign_reviewer','finance_reviewer','support') or p_grant is null then raise exception 'invalid_role_change' using errcode='22023';end if;
  if p_grant then insert into public.user_roles(user_id,role) values(p_user_id,p_role) on conflict do nothing;
  else delete from public.user_roles where user_id=p_user_id and role=p_role;end if;
 elsif p_suspend is not null then
  if public.service_user_has_role(p_user_id,'admin') then raise exception 'admin_requires_owner_review' using errcode='42501';end if;
  insert into public.account_restrictions(user_id,suspended,reason,reviewed_by) values(p_user_id,p_suspend,btrim(p_reason),p_actor_id)
   on conflict(user_id) do update set suspended=excluded.suspended,reason=excluded.reason,reviewed_by=excluded.reviewed_by,updated_at=now();
 else raise exception 'action_required' using errcode='22023';end if;
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'account_access_changed','user',p_user_id,jsonb_build_object('role',p_role,'granted',p_grant,'suspended',p_suspend,'reason',btrim(p_reason)));
 return jsonb_build_object('updated',true);
end; $$;
revoke all on function public.manage_account_access(uuid,uuid,text,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.manage_account_access(uuid,uuid,text,boolean,boolean,text) to service_role;

-- Manual verification records reference independently checked evidence. No raw
-- identity documents or bank credentials are collected in the client.
create table public.account_verification_events (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete restrict,
 check_type text not null check(check_type in ('adult','payout_destination')),
 verified boolean not null,reference text not null check(char_length(btrim(reference)) between 8 and 240),
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 reason text not null check(char_length(btrim(reason)) between 10 and 1000),created_at timestamptz not null default now(),check(user_id<>reviewed_by)
);
alter table public.account_verification_events enable row level security;
revoke all on public.account_verification_events from public,anon,authenticated;
grant all on public.account_verification_events to service_role;
create or replace function public.record_account_verification(p_actor_id uuid,p_user_id uuid,p_type text,p_verified boolean,p_reference text,p_reason text,p_destination_ref text default null,p_masked_label text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_actor_id=p_user_id then raise exception 'independent_reviewer_required' using errcode='42501';end if;
 if p_verified is null or p_reference is null or char_length(btrim(p_reference)) not between 8 and 240 or p_reason is null or char_length(btrim(p_reason)) not between 10 and 1000 then raise exception 'evidence_reference_required' using errcode='22023';end if;
 perform 1 from auth.users where id=p_user_id and email_confirmed_at is not null for update;
 if not found then raise exception 'confirmed_user_required' using errcode='P0002';end if;
 if p_type='adult' then
  if not(public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'support')) then raise exception 'support_role_required' using errcode='42501';end if;
  update public.profiles set adult_verified_at=case when p_verified then now() else null end where id=p_user_id;
 elsif p_type='payout_destination' then
  if not(public.service_user_has_role(p_actor_id,'admin') or public.service_user_has_role(p_actor_id,'finance_reviewer')) then raise exception 'finance_role_required' using errcode='42501';end if;
  if p_destination_ref is null or char_length(btrim(p_destination_ref)) not between 8 and 240 or p_masked_label is null or char_length(btrim(p_masked_label)) not between 3 and 120 then raise exception 'verified_destination_required' using errcode='22023';end if;
  if exists(select 1 from public.payout_destinations where provider_ref=btrim(p_destination_ref) and user_id<>p_user_id) then raise exception 'destination_owned_by_another_user' using errcode='42501';end if;
  insert into public.payout_destinations(user_id,provider_ref,masked_label,status,verified_by,verified_at)
   values(p_user_id,btrim(p_destination_ref),btrim(p_masked_label),case when p_verified then 'verified' else 'disabled' end,p_actor_id,case when p_verified then now() else null end)
   on conflict(provider_ref) do update set masked_label=excluded.masked_label,status=excluded.status,verified_by=p_actor_id,verified_at=excluded.verified_at;
 else raise exception 'invalid_verification_type' using errcode='22023';end if;
 insert into public.account_verification_events(user_id,check_type,verified,reference,reviewed_by,reason) values(p_user_id,p_type,p_verified,btrim(p_reference),p_actor_id,btrim(p_reason));
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_actor_id,'account_verification_recorded','user',p_user_id,jsonb_build_object('check',p_type,'verified',p_verified,'reference',btrim(p_reference)));
 return jsonb_build_object('recorded',true);
end; $$;
revoke all on function public.record_account_verification(uuid,uuid,text,boolean,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_account_verification(uuid,uuid,text,boolean,text,text,text,text) to service_role;

-- Serialize per-account creation quotas, including concurrent Edge instances.
create or replace function app_private.guard_creation_quota()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_user uuid;v_count integer;
begin
 v_user:=nullif(to_jsonb(new)->>tg_argv[0],'')::uuid;
 perform 1 from auth.users where id=v_user for update;
 if not exists(select 1 from public.profiles where id=v_user and adult_verified_at is not null) then raise exception 'adult_verification_required' using errcode='42501';end if;
 if tg_table_name='service_listings' then
  select count(*) into v_count from public.service_listings where owner_id=v_user and status in ('pending','approved');
 else
  execute format('select count(*) from public.%I where %I=$1 and created_at>now()-interval ''1 day''',tg_table_name,tg_argv[0]) into v_count using v_user;
 end if;
 if v_count>=5 then raise exception 'creation_quota_exceeded' using errcode='P0001';end if;
 return new;
end; $$;
revoke all on function app_private.guard_creation_quota() from public,anon,authenticated;
create trigger service_listing_creation_quota before insert on public.service_listings for each row execute function app_private.guard_creation_quota('owner_id');
create trigger news_submission_creation_quota before insert on public.news_submissions for each row execute function app_private.guard_creation_quota('author_id');
create trigger campaign_creation_quota before insert on public.earning_campaigns for each row execute function app_private.guard_creation_quota('sponsor_id');

-- Atomic auditing for server-mediated updates, including failures that otherwise
-- could commit the business update before an HTTP audit call failed.
create or replace function app_private.audit_domain_status()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=nullif(to_jsonb(new)->>tg_argv[0],'')::uuid;
begin
 if new.status is distinct from old.status then
 insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
 values(v_actor,tg_table_name||'_status_changed',tg_table_name,new.id,jsonb_build_object('previous',old.status,'status',new.status));
 end if; return new;
end; $$;
revoke all on function app_private.audit_domain_status() from public,anon,authenticated;
create trigger service_listing_status_audit after update on public.service_listings for each row execute function app_private.audit_domain_status('reviewed_by');
create trigger crypto_campaign_status_audit after update on public.crypto_campaigns for each row execute function app_private.audit_domain_status('reviewed_by');

-- Index fields used in moderation queues, block checks and rate-sensitive writes.
create index user_blocks_reverse_idx on public.user_blocks(blocked_id,blocker_id);
create index community_posts_author_rate_idx on public.community_posts(author_id,created_at desc);
create index service_messages_sender_rate_idx on public.service_messages(sender_id,created_at desc);
create index privacy_requests_queue_idx on public.privacy_requests(status,created_at);
create index service_listings_queue_idx on public.service_listings(status,created_at);
create index communities_queue_idx on public.communities(status,created_at);
create index crypto_campaigns_queue_idx on public.crypto_campaigns(status,created_at);
-- Cover foreign keys without duplicating a usable leading-key index.
do $$ declare fk record;cols text;begin
 for fk in select c.conname,c.conrelid,c.conkey,t.relname from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace
 where c.contype='f' and n.nspname='public' and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indisvalid and i.indpred is null and i.indkey[0:array_length(c.conkey,1)-1] @> c.conkey) loop
  select string_agg(quote_ident(a.attname),',' order by k.ordinality) into cols from unnest(fk.conkey) with ordinality k(attnum,ordinality) join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=k.attnum;
  execute format('create index %I on public.%I (%s)','fk_'||fk.relname||'_'||substr(md5(fk.conname),1,8),fk.relname,cols);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
