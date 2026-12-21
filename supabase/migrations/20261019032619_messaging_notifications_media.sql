begin;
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
  when 'chat:send' then v_capacity:=12;v_period:=60;
  when 'chat:hour' then v_capacity:=120;v_period:=3600;
  when 'chat:request' then v_capacity:=5;v_period:=86400;
  when 'media:reserve' then v_capacity:=10;v_period:=3600;
  when 'media:day' then v_capacity:=30;v_period:=86400;
  when 'media:complete' then v_capacity:=20;v_period:=3600;
  when 'media:read' then v_capacity:=60;v_period:=60;
  when 'notice:send' then v_capacity:=10;v_period:=3600;
  when 'notice:read' then v_capacity:=30;v_period:=60;
  when 'product:create_service_listing' then v_capacity:=5;v_period:=3600;
  when 'product:submit_news' then v_capacity:=5;v_period:=86400;
  when 'product:create_campaign' then v_capacity:=5;v_period:=86400;
  when 'product:request_payout' then v_capacity:=5;v_period:=3600;
  when 'product:create_community_post' then v_capacity:=10;v_period:=3600;
  when 'product:send_service_message' then v_capacity:=12;v_period:=60;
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

create table public.chat_threads(
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'requested' check(status in ('requested','accepted','declined','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(requester_id<>recipient_id)
);
create unique index chat_pair_idx on public.chat_threads(least(requester_id,recipient_id),greatest(requester_id,recipient_id));
create index chat_requester_idx on public.chat_threads(requester_id,updated_at desc);
create index chat_recipient_idx on public.chat_threads(recipient_id,updated_at desc);
create table public.app_media(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 thread_id uuid references public.chat_threads(id) on delete cascade,
 community_id uuid references public.communities(id) on delete cascade,
 purpose text not null check(purpose in ('chat','news')),
 object_path text not null unique, mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 size_bytes integer not null check(size_bytes between 1 and 2097152),
 received_at timestamptz, bound_at timestamptz, purged_at timestamptz,
 created_at timestamptz not null default now(),
 check((purpose='chat' and num_nonnulls(thread_id,community_id)=1) or (purpose='news' and thread_id is null and community_id is null))
);
create index app_media_cleanup_idx on public.app_media(created_at) where purged_at is null;
create index app_media_owner_idx on public.app_media(owner_id,created_at desc);
create index app_media_thread_idx on public.app_media(thread_id) where thread_id is not null;
create index app_media_community_idx on public.app_media(community_id) where community_id is not null;
create table public.chat_messages(
 id uuid primary key default gen_random_uuid(), thread_id uuid references public.chat_threads(id) on delete cascade,
 community_id uuid references public.communities(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null default '' check(char_length(body)<=2000),
 media_id uuid unique references public.app_media(id) on delete set null,
 client_id uuid not null, hidden_at timestamptz,
 created_at timestamptz not null default now(),
 check(num_nonnulls(thread_id,community_id)=1), check(char_length(btrim(body))>0 or media_id is not null),
 unique(sender_id,client_id)
);
create index chat_messages_thread_idx on public.chat_messages(thread_id,created_at desc,id desc) where thread_id is not null;
create index chat_messages_community_idx on public.chat_messages(community_id,created_at desc,id desc) where community_id is not null;
create index chat_messages_sender_idx on public.chat_messages(sender_id,created_at desc);
create index chat_messages_media_idx on public.chat_messages(media_id) where media_id is not null;
alter table public.news_submissions add column photo_id uuid references public.app_media(id) on delete set null;
create index news_submission_photo_idx on public.news_submissions(photo_id) where photo_id is not null;
create or replace view public.news_feed with (security_barrier=true,security_invoker=true) as
 select id,title,case when status='retracted' then '' else body end as body,category_key,source_url,status,published_at,updated_at,retraction_note,
 (status<>'retracted' and exists(select 1 from public.news_submissions n join public.app_media m on m.id=n.photo_id where n.id=news_articles.submission_id and m.purged_at is null)) as has_photo
 from public.news_articles where status in('published','corrected','retracted')
 and not exists(select 1 from public.news_submissions ns join public.user_blocks b on ((b.blocker_id=(select auth.uid()) and b.blocked_id=ns.author_id) or (b.blocker_id=ns.author_id and b.blocked_id=(select auth.uid()))) where ns.id=news_articles.submission_id);
revoke all on public.news_feed from public,anon,authenticated;
create table public.app_notifications(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 title text not null check(char_length(title) between 3 and 120),
 body text not null check(char_length(body) between 1 and 1000),
 kind text not null check(kind in ('admin','chat','review')),
 read_at timestamptz, created_at timestamptz not null default now()
);
create index app_notifications_expiry_idx on public.app_notifications(created_at);
create index app_notifications_user_idx on public.app_notifications(user_id,created_at desc,id desc);
create index app_notifications_actor_idx on public.app_notifications(actor_id) where actor_id is not null;
create table public.push_devices(
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null, token text not null unique check(char_length(token) between 20 and 4096),
 enabled boolean not null default true, updated_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices(user_id);
create table public.push_outbox(
 id uuid primary key default gen_random_uuid(), notification_id uuid not null unique references public.app_notifications(id) on delete cascade,
 attempts integer not null default 0, next_attempt_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','processing','sent','skipped','failed')),
 created_at timestamptz not null default now()
);
create index push_outbox_pending_idx on public.push_outbox(next_attempt_at) where status in ('pending','processing');
create table public.media_cleanup(
 object_path text primary key, not_before timestamptz not null
);
create index media_cleanup_due_idx on public.media_cleanup(not_before);
create function app_private.queue_app_media_delete() returns trigger language plpgsql security definer set search_path='' as $$begin
 insert into public.media_cleanup values(old.object_path,greatest(now(),old.created_at+interval '130 minutes')) on conflict do nothing;return old;end;$$;
revoke all on function app_private.queue_app_media_delete() from public,anon,authenticated;
create trigger app_media_cleanup after delete on public.app_media for each row execute function app_private.queue_app_media_delete();
create function app_private.enqueue_push() returns trigger language plpgsql security definer set search_path='' as $$begin
 insert into public.push_outbox(notification_id) values(new.id); return new;end;$$;
revoke all on function app_private.enqueue_push() from public,anon,authenticated;
create trigger app_notification_push after insert on public.app_notifications for each row execute function app_private.enqueue_push();
do $$declare t text;begin
 foreach t in array array['chat_threads','chat_messages','app_media','app_notifications','push_devices','push_outbox','media_cleanup'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;end;$$;

create function app_private.chat_access(p_user uuid,p_thread uuid,p_community uuid,p_write boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select case when num_nonnulls(p_thread,p_community)<>1 then false
 when p_thread is not null then exists(select 1 from public.chat_threads t where t.id=p_thread and t.status='accepted' and p_user in(t.requester_id,t.recipient_id)
 and not exists(select 1 from public.user_blocks b where (b.blocker_id=t.requester_id and b.blocked_id=t.recipient_id) or (b.blocker_id=t.recipient_id and b.blocked_id=t.requester_id)))
 else exists(select 1 from public.community_memberships m join public.communities c on c.id=m.community_id where c.id=p_community and c.status='published' and m.user_id=p_user and (m.status='active' or (not p_write and m.status='muted'))) end;
$$;
revoke all on function app_private.chat_access(uuid,uuid,uuid,boolean) from public,anon,authenticated;

create function public.messaging_action(p_user uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.chat_threads%rowtype; m public.app_media%rowtype; msg public.chat_messages%rowtype;
 v_thread uuid:=nullif(p_data->>'threadId','')::uuid;v_community uuid:=nullif(p_data->>'communityId','')::uuid;
 v_id uuid:=nullif(p_data->>'id','')::uuid; v_target uuid; v_body text:=btrim(coalesce(p_data->>'body','')); result jsonb;
 v_before timestamptz:=coalesce(nullif(p_data->>'before','')::timestamptz,'infinity'::timestamptz);
begin
 if p_action in ('request_chat','send','reserve_media','submit_news_photo') and not exists(select 1 from public.profiles where id=p_user and adult_verified_at is not null) then raise exception 'adult_verification_required' using errcode='42501';end if;
 if p_action='inbox' then
  select coalesce(jsonb_agg(x),'[]') into result from(select id,requester_id,recipient_id,status,updated_at from public.chat_threads where p_user in(requester_id,recipient_id) and (updated_at,id)<(v_before,coalesce(nullif(p_data->>'beforeId','')::uuid,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)) order by updated_at desc,id desc limit 30)x;
  return jsonb_build_object('threads',result);
 elsif p_action='request_chat' then
  v_target:=(p_data->>'userId')::uuid;
  perform 1 from auth.users where id=p_user for update;
  if v_target=p_user or not exists(select 1 from public.profiles where id=v_target and adult_verified_at is not null) or exists(select 1 from public.account_restrictions where user_id=v_target and suspended)
   or exists(select 1 from public.user_blocks where (blocker_id=p_user and blocked_id=v_target) or (blocker_id=v_target and blocked_id=p_user)) then raise exception 'chat_unavailable' using errcode='42501';end if;
  select * into t from public.chat_threads where least(requester_id,recipient_id)=least(p_user,v_target) and greatest(requester_id,recipient_id)=greatest(p_user,v_target);
  if found then return to_jsonb(t);end if;
  if (select count(*) from public.chat_threads where requester_id=p_user and created_at>now()-interval '1 day')>=5 then raise exception 'rate_limited' using errcode='P0001';end if;
  insert into public.chat_threads(requester_id,recipient_id) values(p_user,v_target) returning * into t;
  insert into public.app_notifications(user_id,actor_id,title,body,kind) values(v_target,p_user,'Private chat request','A member requested a conversation. Accept it in Messages to allow replies.','chat');return to_jsonb(t);
 elsif p_action='respond_chat' then
  select * into t from public.chat_threads where id=v_thread and p_user in(requester_id,recipient_id) for update;
  if not found or p_data->>'decision' not in ('accepted','declined','closed') or (p_data->>'decision'<>'closed' and (t.status<>'requested' or t.recipient_id<>p_user)) then raise exception 'chat_response_denied' using errcode='42501';end if;
  update public.chat_threads set status=p_data->>'decision',updated_at=clock_timestamp() where id=t.id;return jsonb_build_object('saved',true);
 elsif p_action='messages' then
  if not app_private.chat_access(p_user,v_thread,v_community,false) then raise exception 'chat_access_denied' using errcode='42501';end if;
  select coalesce(jsonb_agg(x),'[]') into result from(select cm.id,cm.sender_id,cm.body,cm.media_id,cm.created_at,
   case when cm.sender_id=p_user then 'You' else coalesce(nullif(p.display_name,''),'Member') end author_name
   from public.chat_messages cm join public.profiles p on p.id=cm.sender_id
   where (cm.thread_id=v_thread or cm.community_id=v_community) and cm.hidden_at is null and (cm.created_at,cm.id)<(v_before,coalesce(nullif(p_data->>'beforeId','')::uuid,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
   and not exists(select 1 from public.user_blocks b where (b.blocker_id=p_user and b.blocked_id=cm.sender_id) or (b.blocker_id=cm.sender_id and b.blocked_id=p_user))
   order by cm.created_at desc,cm.id desc limit 30)x;return result;
 elsif p_action='send' then
  -- Retries return the original item and never duplicate an attachment or notification.
  perform 1 from auth.users where id=p_user for update;
  if v_thread is not null then perform 1 from public.chat_threads where id=v_thread for update;else perform 1 from public.community_memberships where community_id=v_community and user_id=p_user for update;end if;
  if not app_private.chat_access(p_user,v_thread,v_community,true) then raise exception 'chat_access_denied' using errcode='42501';end if;
  select * into msg from public.chat_messages where sender_id=p_user and client_id=(p_data->>'clientId')::uuid;
  if found then
   if msg.thread_id is distinct from v_thread or msg.community_id is distinct from v_community or msg.body<>v_body or msg.media_id is distinct from nullif(p_data->>'mediaId','')::uuid then raise exception 'retry_content_changed' using errcode='22023';end if;
   return to_jsonb(msg);
  end if;
  if (select count(*) from public.chat_messages where sender_id=p_user and created_at>now()-interval '1 minute')>=12 or (select count(*) from public.chat_messages where sender_id=p_user and created_at>now()-interval '1 hour')>=120 then raise exception 'rate_limited' using errcode='P0001';end if;
  if nullif(p_data->>'mediaId','') is not null then
   select * into m from public.app_media where id=(p_data->>'mediaId')::uuid for update;
   if not found or m.owner_id<>p_user or m.purpose<>'chat' or m.thread_id is distinct from v_thread or m.community_id is distinct from v_community or m.received_at is null or m.purged_at is not null or m.bound_at is not null or m.created_at<now()-interval '1 day' then raise exception 'attachment_unavailable' using errcode='42501';end if;
   update public.app_media set bound_at=now() where id=m.id;
  end if;
  insert into public.chat_messages(thread_id,community_id,sender_id,body,media_id,client_id) values(v_thread,v_community,p_user,v_body,m.id,(p_data->>'clientId')::uuid) returning * into msg;
  if v_thread is not null then
   update public.chat_threads set updated_at=clock_timestamp() where id=v_thread returning * into t;
   insert into public.app_notifications(user_id,actor_id,title,body,kind) values(case when t.requester_id=p_user then t.recipient_id else t.requester_id end,p_user,'New private message','Open Messages to read your conversation.','chat');
  end if;
  return to_jsonb(msg);
 elsif p_action='reserve_media' then
  perform 1 from auth.users where id=p_user for update;
  if p_data->>'purpose'='chat' and not app_private.chat_access(p_user,v_thread,v_community,true) then raise exception 'chat_access_denied' using errcode='42501';end if;
  if (select count(*) from public.app_media where owner_id=p_user and created_at>now()-interval '1 hour')>=10 or (select count(*) from public.app_media where owner_id=p_user and created_at>now()-interval '1 day')>=30 then raise exception 'rate_limited' using errcode='P0001';end if;
  v_id:=gen_random_uuid();
  insert into public.app_media(id,owner_id,thread_id,community_id,purpose,object_path,mime_type,size_bytes)
   values(v_id,p_user,v_thread,v_community,p_data->>'purpose',p_user::text||'/'||v_id::text,p_data->>'mimeType',(p_data->>'size')::int) returning * into m;return to_jsonb(m);
 elsif p_action='complete_media' then
  select * into m from public.app_media where id=v_id and owner_id=p_user for update;
  if not found or m.created_at<now()-interval '2 hours' or m.purged_at is not null or m.bound_at is not null or (m.purpose='chat' and not app_private.chat_access(p_user,m.thread_id,m.community_id,true)) then raise exception 'attachment_unavailable' using errcode='42501';end if;
  update public.app_media set received_at=coalesce(received_at,now()) where id=m.id;return jsonb_build_object('saved',true);
 elsif p_action='media_access' then
  select * into m from public.app_media where id=v_id;
  if not found or m.received_at is null or m.purged_at is not null then raise exception 'attachment_unavailable' using errcode='42501';end if;
  if m.purpose='chat' then
   if not app_private.chat_access(p_user,m.thread_id,m.community_id,false) or not exists(select 1 from public.chat_messages cm where cm.media_id=m.id and cm.hidden_at is null)
    or exists(select 1 from public.user_blocks where (blocker_id=p_user and blocked_id=m.owner_id) or (blocker_id=m.owner_id and blocked_id=p_user)) then raise exception 'attachment_access_denied' using errcode='42501';end if;
  elsif m.owner_id<>p_user and not exists(select 1 from public.user_roles where user_id=p_user and role in('admin','editor')) and exists(select 1 from public.user_blocks where (blocker_id=p_user and blocked_id=m.owner_id) or (blocker_id=m.owner_id and blocked_id=p_user)) then raise exception 'attachment_access_denied' using errcode='42501';
  elsif m.owner_id<>p_user and not exists(select 1 from public.user_roles where user_id=p_user and role in('admin','editor')) and not exists(select 1 from public.news_submissions ns join public.news_articles a on a.submission_id=ns.id where ns.photo_id=m.id and a.status in('published','corrected')) then raise exception 'attachment_access_denied' using errcode='42501';end if;
  return jsonb_build_object('path',m.object_path);
 elsif p_action='submit_news_photo' then
  perform 1 from auth.users where id=p_user for update;
  if (select count(*) from public.news_submissions where author_id=p_user and created_at>now()-interval '1 day')>=5 then raise exception 'rate_limited' using errcode='P0001';end if;
  if v_id is not null then
   select * into m from public.app_media where id=v_id and owner_id=p_user and purpose='news' and bound_at is null and received_at is not null and purged_at is null and created_at>now()-interval '1 day' for update;
   if not found then raise exception 'attachment_unavailable' using errcode='42501';end if;
   update public.app_media set bound_at=now() where id=m.id;
  end if;
  insert into public.news_submissions(author_id,proposed_title,body,category_key,source_url,photo_id) values(p_user,p_data->>'title',v_body,p_data->>'category',nullif(p_data->>'sourceUrl',''),m.id) returning id into v_id;
  return jsonb_build_object('id',v_id,'status','submitted');
 elsif p_action='notifications' then
  select coalesce(jsonb_agg(x),'[]') into result from(select id,title,body,kind,read_at,created_at from public.app_notifications where user_id=p_user and (created_at,id)<(v_before,coalesce(nullif(p_data->>'beforeId','')::uuid,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)) order by created_at desc,id desc limit 30)x;return result;
 elsif p_action='read_notice' then
  update public.app_notifications set read_at=coalesce(read_at,now()) where id=v_id and user_id=p_user;return jsonb_build_object('saved',true);
 elsif p_action='admin_notice' then
  if not exists(select 1 from public.user_roles where user_id=p_user and role='admin') then raise exception 'admin_required' using errcode='42501';end if;
  v_target:=(p_data->>'userId')::uuid;
  if not exists(select 1 from public.profiles where id=v_target) then raise exception 'recipient_unavailable' using errcode='42501';end if;
  insert into public.app_notifications(user_id,actor_id,title,body,kind) values(v_target,p_user,p_data->>'title',v_body,'admin') returning id into v_id;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata) values(p_user,'admin_notification_sent','app_notification',v_id,jsonb_build_object('recipient',v_target));return jsonb_build_object('id',v_id);
 elsif p_action='hide_message' then
  if not exists(select 1 from public.chat_messages cm where cm.id=v_id and ((cm.sender_id=p_user) or (cm.community_id is not null and exists(select 1 from public.user_roles where user_id=p_user and role in('admin','community_moderator'))))) then raise exception 'message_moderation_denied' using errcode='42501';end if;
  update public.chat_messages set hidden_at=now() where id=v_id;
  update public.app_media set purged_at=null where id=(select media_id from public.chat_messages where id=v_id);
  insert into public.audit_events(actor_user_id,action,target_type,target_id) values(p_user,'chat_message_hidden','chat_message',v_id);return jsonb_build_object('saved',true);
 end if;
 raise exception 'unknown_action' using errcode='22023';
end;$$;
revoke all on function public.messaging_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.messaging_action(uuid,text,jsonb) to service_role;
create function public.claim_push_batch() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;begin
 update public.push_outbox set status='failed' where status='processing' and attempts>=5 and next_attempt_at<=now();
 with chosen as (select id from public.push_outbox where status in('pending','processing') and next_attempt_at<=now() and attempts<5 order by next_attempt_at limit 10 for update skip locked),
 claimed as(update public.push_outbox o set status='processing',attempts=attempts+1,next_attempt_at=now()+interval '3 minutes' from chosen c where o.id=c.id returning o.id,o.notification_id,o.attempts)
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'notificationId',n.id,'userId',n.user_id,'attempts',c.attempts)),'[]') into result from claimed c join public.app_notifications n on n.id=c.notification_id;
 return result;end;$$;
revoke all on function public.claim_push_batch() from public,anon,authenticated;
grant execute on function public.claim_push_batch() to service_role;
create table app_private.messaging_maintenance(token_hash text primary key);
alter table app_private.messaging_maintenance enable row level security;
revoke all on app_private.messaging_maintenance from public,anon,authenticated;
create function public.authorize_messaging_maintenance(p_token text) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from app_private.messaging_maintenance where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex'));$$;
revoke all on function public.authorize_messaging_maintenance(text) from public,anon,authenticated;
grant execute on function public.authorize_messaging_maintenance(text) to service_role;
create function public.register_push_device(p_user uuid,p_id uuid,p_session uuid,p_token text) returns void language plpgsql security definer set search_path='' as $$begin
 perform 1 from auth.users where id=p_user for update;
 if not coalesce((public.get_api_access(p_user,p_session)->>'active')::boolean,false) then raise exception 'session_required' using errcode='42501';end if;
 -- A token belongs to the last signed-in account on this installation.
 delete from public.push_devices where token=p_token and id<>p_id;
 insert into public.push_devices(id,user_id,session_id,token) values(p_id,p_user,p_session,p_token) on conflict(id) do update set user_id=p_user,session_id=p_session,token=p_token,enabled=true,updated_at=now();
 update public.push_devices set enabled=false where user_id=p_user and id in(select id from public.push_devices where user_id=p_user and enabled order by updated_at desc offset 3);
 delete from public.push_devices where user_id=p_user and not enabled and id in(select id from public.push_devices where user_id=p_user order by updated_at desc offset 10);
end;$$;
revoke all on function public.register_push_device(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.register_push_device(uuid,uuid,uuid,text) to service_role;
create function public.app_media_cleanup_candidates() returns table(id uuid,object_path text) language sql stable security definer set search_path='' as $$select id,object_path from public.app_media where purged_at is null and created_at<now()-interval '130 minutes' and ((bound_at is null and created_at<now()-interval '1 day') or created_at<now()-interval '90 days' or exists(select 1 from public.chat_messages cm where cm.media_id=app_media.id and cm.hidden_at is not null)) order by created_at limit 20;$$;
revoke all on function public.app_media_cleanup_candidates() from public,anon,authenticated;
grant execute on function public.app_media_cleanup_candidates() to service_role;
create function app_private.notify_status_change() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid;begin
 if new.status is distinct from old.status then
 who:=(to_jsonb(new)->>tg_argv[0])::uuid;
 insert into public.app_notifications(user_id,title,body,kind) values(who,tg_argv[1],tg_argv[2]||replace(new.status,'_',' ')||'. Open the relevant section for details.','review');
 end if;return new;end;$$;
revoke all on function app_private.notify_status_change() from public,anon,authenticated;
create trigger news_status_notice after update of status on public.news_submissions for each row execute function app_private.notify_status_change('author_id','News review update','Your story status is now ');
create trigger kyc_status_notice after update of status on public.kyc_applications for each row execute function app_private.notify_status_change('user_id','Verification update','Your verification status is now ');
create trigger payout_status_notice after update of status on public.payout_requests for each row execute function app_private.notify_status_change('user_id','Withdrawal update','Your withdrawal status is now ');
create trigger listing_status_notice after update of status on public.service_listings for each row execute function app_private.notify_status_change('owner_id','Service listing update','Your listing status is now ');
create or replace function public.review_news_submission(p_actor_id uuid, p_submission_id uuid, p_decision text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_submission public.news_submissions%rowtype; v_article public.news_articles%rowtype;
begin
  if not (public.service_user_has_role(p_actor_id,'editor') or public.service_user_has_role(p_actor_id,'admin')) then raise exception 'editor_role_required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject','needs_changes') then raise exception 'invalid_review_decision' using errcode='22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason)>1000 then raise exception 'review_reason_required' using errcode='22023'; end if;
  select * into v_submission from public.news_submissions where id=p_submission_id for update;
  if not found or v_submission.status not in ('submitted','in_review','needs_changes') then raise exception 'news_submission_not_pending' using errcode='P0001'; end if;
  if v_submission.author_id = p_actor_id then raise exception 'self_review_not_allowed' using errcode='42501'; end if;
  if p_decision='approve' then
    insert into public.news_articles(submission_id,title,body,category_key,source_url,status,published_by)
      values(v_submission.id,v_submission.proposed_title,v_submission.body,v_submission.category_key,v_submission.source_url,'published',p_actor_id)
      returning * into v_article;
    update public.news_submissions set status='published',reviewer_id=p_actor_id,reviewer_reason=btrim(p_reason) where id=p_submission_id;
  else
    update public.news_submissions set status=case when p_decision='reject' then 'rejected' else 'needs_changes' end,
      reviewer_id=p_actor_id,reviewer_reason=btrim(p_reason) where id=p_submission_id;
  end if;
  insert into public.audit_events(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor_id,'news_submission_reviewed','news_submission',p_submission_id,jsonb_build_object('decision',p_decision,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_submission_id,'status',case when p_decision='approve' then 'published' else case when p_decision='reject' then 'rejected' else 'needs_changes' end end,
    'article_id',case when p_decision='approve' then v_article.id else null end);
end; $$;
revoke all on function public.review_news_submission(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.review_news_submission(uuid,uuid,text,text) to service_role;


commit;
-- Supabase Storage/Vault setup is skipped by embedded Postgres tests.
do $setup$ declare v_token text;begin
 if to_regclass('storage.buckets') is null then return;end if;
 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('app-photos','app-photos',false,2097152,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=excluded.allowed_mime_types;
 select decrypted_secret into v_token from vault.decrypted_secrets where name='signal_messaging_worker_token';
 if v_token is null then v_token:=encode(extensions.gen_random_bytes(32),'hex');perform vault.create_secret(v_token,'signal_messaging_worker_token','Scoped messaging worker authentication');end if;
 insert into app_private.messaging_maintenance values(encode(sha256(convert_to(v_token,'UTF8')),'hex')) on conflict do nothing;
 perform cron.schedule('signal-messaging-maintenance','*/5 * * * *',$job$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='signal_kyc_project_url')||'/functions/v1/messaging-api',headers:=jsonb_build_object('Content-Type','application/json','x-messaging-maintenance-token',(select decrypted_secret from vault.decrypted_secrets where name='signal_messaging_worker_token')),body:='{}'::jsonb,timeout_milliseconds:=60000);$job$);
end;$setup$;

