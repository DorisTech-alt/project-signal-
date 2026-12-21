-- Storage and scheduled deletion are installed on Supabase only. Embedded SQL tests
-- have no Storage/Vault/HTTP service; they test the metadata/queue contract separately.
do $setup$
declare v_token text;
begin
 if to_regclass('storage.buckets') is null then return;end if;
 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('verification-private','verification-private',false,4194304,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
 execute 'create extension if not exists pg_cron';
 execute 'create extension if not exists pg_net with schema extensions';
 select decrypted_secret into v_token from vault.decrypted_secrets where name='signal_kyc_retention_token';
 if v_token is null then v_token:=encode(extensions.gen_random_bytes(32),'hex');perform vault.create_secret(v_token,'signal_kyc_retention_token','Scoped token: delete expired verification files only');end if;
 insert into app_private.kyc_maintenance(token_hash) values(encode(sha256(convert_to(v_token,'UTF8')),'hex')) on conflict do nothing;
 if not exists(select 1 from vault.decrypted_secrets where name='signal_kyc_project_url') then
 perform vault.create_secret('https://gnzjjlwkzouppyrmxtoq.supabase.co','signal_kyc_project_url','Connected verification service URL; update for another environment');end if;
 perform cron.schedule('signal-kyc-retention','*/15 * * * *',$job$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='signal_kyc_project_url')||'/functions/v1/kyc-api',
  headers:=jsonb_build_object('Content-Type','application/json','x-kyc-maintenance-token',(select decrypted_secret from vault.decrypted_secrets where name='signal_kyc_retention_token')),
  body:='{}'::jsonb,timeout_milliseconds:=10000
 );
 $job$);
end;
$setup$;
