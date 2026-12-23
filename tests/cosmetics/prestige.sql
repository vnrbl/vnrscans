-- Disposable local fixture only. No hosted access. All changes roll back.
begin;
set local role postgres;
set local statement_timeout='120s';
do $test$
declare
 a uuid:=(select user_id from public.profiles where username='atelier-alpha');
 b uuid:=(select user_id from public.profiles where username='atelier-beta');
 mod_id uuid:=gen_random_uuid();
 series_key uuid:=(select id from public.series where slug='fx-alpha-chronicles');
 ch uuid; entry uuid; sub uuid; moment uuid; vote uuid;
 goal int; sl text; before_date timestamptz; o public.prestige_orders; labels jsonb;
begin
 if current_database() not like 'prestige%' or a is null or b is null or series_key is null then raise exception 'Synthetic database required'; end if;
 assert (select count(*) from public.cosmetic_catalog where metadata?'edition')=360;
 assert not has_function_privilege('authenticated','public.prestige_award(uuid)','execute');
 assert not has_table_privilege('authenticated','public.prestige_scores','insert');
 assert not has_table_privilege('anon','public.prestige_orders','select');
 assert (public.prestige_board('supporter',0,null)) is null;
 assert (public.prestige_board('popular',0,null)) is null;
 assert (public.prestige_stats(a)->>'uniqueChapters')::int=0;
 select min(unlocked_at) into before_date from public.user_achievements where user_id=b;
 begin
  perform public.save_atelier_equipment(a,'{"titleId":"p-vnrscans-creator-title"}','{quest-abyssal-monarch}');
  raise exception 'Creator accepted without role';
 exception when insufficient_privilege then null; end;
 insert into public.user_roles(user_id,role) values(a,'admin');
 assert public.prestige_access(array[a])->a::text->'ids'?'p-vnrscans-creator-title';
 begin
  perform public.save_atelier_equipment(a,'{"titleId":"p-iron-oath-title"}','{}');
  raise exception 'Admin rank bypass';
 exception when insufficient_privilege then null; end;
 perform public.prestige_manage(a,'event','sovereign',jsonb_build_object('enabled',true,'starts',now()-interval '30 days','ends',now()+interval '1 day'),'Synthetic event');
 update public.prestige_products set enabled=true,test_price='price_fixture' where edition='emerald-dominion';
 o:=public.prestige_reserve(b,'emerald-dominion');
 assert o.id is not null;
 assert (public.prestige_reserve(b,'emerald-dominion')).id is null;
 update public.prestige_orders set session_id='test-session' where id=o.id;
 begin
  perform public.prestige_settle('invalid','paid',o.id,'test-session','test-payment',b,o.price,1,'usd',now());
  raise exception 'Price check failed';
 exception when others then if sqlerrm<>'Settlement mismatch' then raise; end if; end;
 perform public.prestige_settle('good','paid',o.id,'test-session','test-payment',b,o.price,1000,'usd',now());
 perform public.prestige_settle('good','paid',o.id,'test-session','test-payment',b,o.price,1000,'usd',now());
 assert (select count(*) from public.cosmetic_entitlements where source_record_id=o.id::text)=8;
 assert public.prestige_access(array[b])->b::text->'ids'?'p-emerald-dominion-tag';
 perform public.prestige_settle('refund','reversed',null,null,'test-payment',null,null,null,null,null);
 assert not (public.prestige_access(array[b])->b::text->'ids'?'p-emerald-dominion-tag');
 update public.vip_subscriptions set payment_provider='stripe',amount_cents=1000,starts_at=now()-interval '10 days',expires_at=now()+interval '10 days'
 where user_id=a and status='active' returning id into sub;
 perform public.prestige_receipt(sub,'fixture-receipt',now()-interval '10 days');
 update public.prestige_boards set enabled=true;
 assert public.prestige_access(array[a])->a::text->'ids'?'p-primordial-void-title';
 assert public.prestige_access(array[a])->a::text->'ids'?'p-supreme-god-emperor-title';
 update public.vip_subscriptions set expires_at=now()-interval '1 second' where id=sub;
 assert not (public.prestige_access(array[a])->a::text->'ids'?'p-primordial-void-title');
 update public.vip_subscriptions set expires_at=now()+interval '1 day' where id=sub;
 perform public.prestige_settle('chargeback','reversed',null,null,'fixture-receipt',null,null,null,null,null);
 assert not (public.prestige_access(array[a])->a::text->'ids'?'p-supreme-god-emperor-title');
 update public.prestige_accounts set joined=now()-interval '3 years',confirmed=true;
 select id into ch from public.chapters where series_id=series_key limit 1;
 insert into public.chapter_pages(chapter_id,page_number,image_url) values(ch,1,'/cosmetics/fox.svg') on conflict do nothing;
 assert public.prestige_checkpoint(b,ch,'open',now(),true)='open';
 assert public.prestige_checkpoint(b,ch,'finish',now(),true)='wait';
 update public.prestige_sessions set started=now()-interval '25 seconds' where user_id=b;
 select id into entry from public.chapter_pages where chapter_id=ch order by page_number desc limit 1;
 assert public.prestige_checkpoint(b,ch,'middle',now(),true,gen_random_uuid())='wait';
 assert public.prestige_checkpoint(b,ch,'middle',now(),true,entry)='middle';
 update public.prestige_sessions set middle=now()-interval '9 seconds' where user_id=b;
 assert public.prestige_checkpoint(b,ch,'finish',now(),true,entry)='recorded';
 assert public.prestige_checkpoint(b,ch,'finish',now(),true)='recorded';
 assert (public.prestige_stats(b)->>'uniqueChapters')::int=1;
 insert into public.prestige_reads select b,id,now()-row_number() over()*interval '1 day' from public.chapters on conflict do nothing;
 insert into public.moments(user_id,series_id,page_number,media_key,media_url,visibility) values(a,series_key,1,'qa','/qa','public') returning id into moment;
 insert into public.moment_likes(user_id,moment_id) values(a,moment) returning id into vote;
 insert into public.prestige_review values('engagement',vote,true,b,now());
 assert jsonb_array_length(public.prestige_board('popular',0,null)->'rows')=0;
 insert into auth.users(id,created_at) values(mod_id,now());
 insert into public.user_roles(user_id,role) values(mod_id,'admin') on conflict do nothing;
 insert into public.moment_likes(user_id,moment_id) values(b,moment) returning id into vote;
 perform public.prestige_manage(mod_id,'review',vote::text,'{"kind":"engagement","enabled":true}','Independent moderation');
 assert public.prestige_board('popular',0,a)->>'mine'='1';
 update public.prestige_accounts set excluded=true where user_id=b;
 assert public.prestige_board('popular',0,a)->>'mine' is null;
 update public.prestige_accounts set excluded=false where user_id=b;
 insert into public.chapters(series_id,chapter_number,slug,status,novel_content)
 select series_key,1000000+n,'prestige-fixture-'||n,'published','Fixture' from generate_series(1,100000)n;
 analyze public.chapters;
 foreach goal in array array[499,500,9999,10000,99999,100000] loop
  insert into public.prestige_reads select a,id,now()-(chapter_number::int%20)*interval '1 day' from public.chapters
   where series_id=series_key and chapter_number between 1000001 and 1000000+goal on conflict do nothing;
  analyze public.prestige_reads;
  perform public.prestige_award(a);
  assert (public.prestige_stats(a)->>'uniqueChapters')::int=goal;
  sl:=case when goal<=500 then 'reed-courier' when goal<=10000 then 'inkbound-eclipse' else 'abyssal-monarch' end;
  assert (exists(select from public.user_achievements where user_id=a and achievement_type='quest-'||sl))=(goal in (500,10000,100000));
 end loop;
 assert public.prestige_award(a)='{}'::text[];
 update public.prestige_events set ends=now()-interval '1 minute' where id='sovereign';
 assert public.prestige_access(array[a])->a::text->'ids'?'p-iron-oath-title';
 assert (select min(unlocked_at) from public.user_achievements where user_id=b)=before_date;
 perform public.prestige_manage(a,'refresh','boards','{}','Rebuild fixture board');
 assert public.prestige_board('readers',0,a)->>'mine'='1';
 assert jsonb_array_length(public.prestige_board('readers',0,a)->'rows')=1;
end $test$;
rollback;
