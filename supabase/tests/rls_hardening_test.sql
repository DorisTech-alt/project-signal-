begin;
select plan(5);

select ok(
  not has_table_privilege('anon', 'public.user_roles', 'select'),
  'anonymous role cannot read role assignments'
);
select ok(
  not has_table_privilege('authenticated', 'public.user_roles', 'insert'),
  'signed-in users cannot assign roles directly'
);
select ok(
  not has_table_privilege('authenticated', 'public.audit_events', 'select'),
  'signed-in users cannot read the audit table directly'
);
select ok(
  not has_table_privilege('authenticated', 'public.moderation_cases', 'select'),
  'signed-in users cannot read moderation cases directly'
);
select ok(
  not exists (
    select 1
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'every current public base table has row level security enabled'
);

select * from finish();
rollback;
