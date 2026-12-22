alter table public.needs
  add column if not exists title text;

update public.needs
set title = left(coalesce(nullif(btrim(description), ''), 'Untitled need'), 80)
where title is null;

alter table public.needs
  alter column title set not null,
  alter column broad_area_label drop not null;

drop function if exists public.submit_need(uuid,text,text,text,text,text,text,bigint,bigint,text,boolean);

create function public.submit_need(
  p_user_id uuid,
  p_idempotency_key text,
  p_payload_hash text,
  p_title text,
  p_description text,
  p_broad_area_label text,
  p_category_key text,
  p_frequency text,
  p_budget_min_kobo bigint,
  p_budget_max_kobo bigint,
  p_timing text,
  p_over_18 boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_existing public.idempotency_records%rowtype;
  v_need_id uuid;
  v_response jsonb;
begin
  if p_user_id is null or not p_over_18 then
    raise exception 'adult_attestation_required' using errcode = '22023';
  end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 200 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;
  if p_payload_hash is null or p_payload_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_payload_hash' using errcode = '22023';
  end if;
  if p_title is null or char_length(btrim(p_title)) < 1 or char_length(btrim(p_title)) > 80 then
    raise exception 'invalid_need_title' using errcode = '22023';
  end if;
  if p_description is null or char_length(btrim(p_description)) < 1 or char_length(btrim(p_description)) > 240 then
    raise exception 'invalid_need_description' using errcode = '22023';
  end if;
  if p_broad_area_label is not null and char_length(btrim(p_broad_area_label)) > 80 then
    raise exception 'invalid_need_location' using errcode = '22023';
  end if;
  if p_category_key not in ('Daily essentials','Learning and skills','Transport and access','Food and convenience','Repairs and services','Other / not sure') then
    raise exception 'invalid_need_category' using errcode = '22023';
  end if;
  if p_frequency not in ('Often','Sometimes','Rarely') then
    raise exception 'invalid_need_frequency' using errcode = '22023';
  end if;
  if p_timing not in ('No preference','As soon as practical','Within a week','Within a month','Longer term') then
    raise exception 'invalid_need_timing' using errcode = '22023';
  end if;
  if p_budget_min_kobo is not null and p_budget_min_kobo < 0 then
    raise exception 'invalid_need_budget' using errcode = '22023';
  end if;
  if p_budget_max_kobo is not null and p_budget_max_kobo < 0 then
    raise exception 'invalid_need_budget' using errcode = '22023';
  end if;
  if p_budget_min_kobo is not null and p_budget_max_kobo is not null and p_budget_min_kobo > p_budget_max_kobo then
    raise exception 'invalid_need_budget_range' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'profile_not_found' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':submit_need:' || p_idempotency_key, 0));
  select * into v_existing
  from public.idempotency_records ir
  where ir.user_id = p_user_id and ir.operation = 'submit_need' and ir.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.payload_hash <> p_payload_hash then
      raise exception 'idempotency_key_reused_with_different_payload' using errcode = '22023';
    end if;
    return v_existing.response_json;
  end if;

  if (select count(*) from public.needs n where n.author_id = p_user_id and n.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'submission_rate_limited' using errcode = 'P0001';
  end if;

  insert into public.needs(
    author_id, title, description, broad_area_label, category_key, frequency,
    budget_min_kobo, budget_max_kobo, timing, status, adult_attested_at, adult_attestation_version
  )
  values (
    p_user_id, btrim(p_title), btrim(p_description), nullif(btrim(coalesce(p_broad_area_label, '')), ''),
    p_category_key, p_frequency, p_budget_min_kobo, p_budget_max_kobo,
    coalesce(nullif(p_timing, ''), 'No preference'), 'pending', now(), 'adult-only-v1'
  )
  returning id into v_need_id;

  v_response := jsonb_build_object('id', v_need_id, 'status', 'pending', 'created_at', now());
  insert into public.audit_events(actor_user_id, action, target_type, target_id, metadata)
    values (p_user_id, 'need_submitted', 'need', v_need_id, jsonb_build_object('status', 'pending', 'category_key', p_category_key));
  insert into public.idempotency_records(user_id, operation, idempotency_key, payload_hash, response_json)
    values (p_user_id, 'submit_need', p_idempotency_key, p_payload_hash, v_response);
  return v_response;
end;
$function$;

revoke all on function public.submit_need(uuid,text,text,text,text,text,text,text,bigint,bigint,text,boolean) from public, anon, authenticated;
grant execute on function public.submit_need(uuid,text,text,text,text,text,text,text,bigint,bigint,text,boolean) to service_role;
