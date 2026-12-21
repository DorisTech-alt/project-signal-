-- Project Signal RLS follow-up: prevent newly created public-schema objects from
-- accidentally inheriting browser access. Apply only after reviewing the target
-- Supabase project and migration owner. Existing object grants are unchanged.
begin;

alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from anon, authenticated;
-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default. Remove that
-- default so each future RPC/trigger helper must receive an explicit grant.
alter default privileges in schema public
  revoke execute on functions from public;
alter default privileges in schema public
  revoke execute on functions from anon, authenticated;

commit;
