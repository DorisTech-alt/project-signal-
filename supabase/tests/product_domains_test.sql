-- Run after all migrations on a disposable local Supabase database.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

select ok(not has_table_privilege('anon','public.service_listings','select'), 'anonymous users cannot read private service listing rows directly');
select ok(not has_table_privilege('authenticated','public.service_listings','insert'), 'browser cannot insert a service listing directly');
select ok(not has_table_privilege('authenticated','public.community_posts','insert'), 'browser cannot insert a community post directly');
select ok(not has_table_privilege('authenticated','public.community_occupation_requests','select'), 'members cannot read the private trade-group request table directly');
select ok(not has_table_privilege('authenticated','public.community_occupation_requests','insert'), 'members cannot create trade-group requests without the guarded workflow');
select ok(not has_function_privilege('authenticated','public.review_community_occupation_request(uuid,uuid,text,text)','execute'), 'members cannot approve or reject trade-group requests directly');
select ok(not has_function_privilege('authenticated','public.request_community_occupation_access(uuid,uuid,text)','execute'), 'members cannot call the guarded trade-group request RPC directly');
select ok(not has_function_privilege('authenticated','public.set_community_membership(uuid,uuid,boolean)','execute'), 'members cannot bypass the join checks with a direct membership RPC call');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='community_occupation_requests' and policyname='verified_device_required' and permissive='RESTRICTIVE'), 'new private requests table keeps the trusted-device policy');
select ok(not has_table_privilege('authenticated','public.service_inquiries','insert'), 'browser cannot create a service inquiry without the guarded workflow');
select ok(not has_table_privilege('authenticated','public.service_messages','insert'), 'browser cannot insert service messages without participant and rate checks');
select ok(not has_table_privilege('authenticated','public.news_submissions','insert'), 'browser cannot submit news directly to the table');
select ok(not has_table_privilege('authenticated','public.earning_campaigns','update'), 'browser cannot change campaign funding or publication state');
select ok(not has_table_privilege('authenticated','public.reward_ledger','insert'), 'browser cannot credit its own reward ledger');
select ok(not has_table_privilege('authenticated','public.payout_requests','insert'), 'browser cannot bypass payout request validation');
select ok(not has_table_privilege('authenticated','public.payout_destinations','insert'), 'users cannot self-verify payout destinations');
select ok(not has_table_privilege('authenticated','public.crypto_campaigns','insert'), 'browser cannot add unreviewed crypto campaign links');
select ok(not has_table_privilege('anon','public.service_listing_feed','select'), 'service feed cannot bypass the rate-limited endpoint');
select ok(not has_table_privilege('anon','public.news_feed','select'), 'news feed cannot bypass the rate-limited endpoint');
select ok(not has_table_privilege('anon','public.service_review_feed','select'), 'reviews cannot bypass the rate-limited endpoint');
select ok(not has_table_privilege('anon','public.news_articles','select'), 'anonymous users cannot read the private news article table directly');
select ok(not has_function_privilege('authenticated','public.apply_to_campaign(uuid,uuid,boolean)','execute'), 'authenticated users cannot call the privileged campaign workflow RPC directly');
select ok(not has_function_privilege('authenticated','public.create_service_inquiry(uuid,uuid,text)','execute'), 'authenticated users cannot call the privileged service inquiry RPC directly');
select ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r'
      and c.relname in ('service_listings','service_inquiries','service_messages','service_reviews','communities','community_memberships','community_posts','news_submissions','news_articles','news_article_revisions','earning_campaigns','campaign_applications','campaign_appeals','reward_ledger','payout_destinations','payout_requests','crypto_campaigns','user_blocks','community_occupation_requests')
      and not c.relrowsecurity
  ), 'all product domain tables have RLS enabled'
);
select * from finish();
rollback;
