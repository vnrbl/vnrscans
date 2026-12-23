-- Isolated display fixture for a disposable clone. Never apply as a migration.
begin;
set local role postgres;
do $$
declare
 member uuid; voter uuid; reviewer uuid:=gen_random_uuid(); subscription_key uuid;
 moment uuid; vote uuid; members uuid[]:='{}'; voters uuid[]:='{}'; n int; k int;
 chapter uuid:=(select id from public.chapters limit 1);
begin
 if current_database()<>'prestige24' or not exists(select from public.profiles where username='atelier-alpha')
 then raise exception 'Wrong fixture database';end if;
 insert into auth.users(id,email,created_at) values(reviewer,'reviewer@local.test',now());
 insert into public.user_roles(user_id,role) values(reviewer,'admin');
 for n in 1..3 loop
  member:=gen_random_uuid(); voter:=gen_random_uuid();
  members:=array_append(members,member);voters:=array_append(voters,voter);
  insert into auth.users(id,email,created_at) values(member,'medal'||n||'@local.test',now()-interval '1 year'),(voter,'reader'||n||'@local.test',now()-interval '1 year');
  insert into public.prestige_accounts values(member,now()-interval '1 year'+n*interval '1 day',true,false),(voter,now()-interval '1 year',true,false);
  update public.profiles set display_name=(array['Jade Reader','Winter Sage','Ink Courier'])[n],profile_visibility='public',show_statistics=true,is_vip=true,vip_tier='supporter',vip_expires_at=now()+interval '1 day' where user_id=member;
  update public.profiles set profile_visibility='private' where user_id=voter;
  insert into public.prestige_reads select voter,id,now()-row_number() over()*interval '1 day' from public.chapters limit 16;
  insert into public.vip_subscriptions(user_id,plan_id,status,amount_cents,starts_at,expires_at,payment_provider)
   values(member,'supporter','active',1000,now()-interval '80 days',now()+interval '1 day','stripe') returning id into subscription_key;
  perform public.prestige_receipt(subscription_key,'fixture-'||n,now()-interval '80 days');
 end loop;
 for n in 1..3 loop
  insert into public.moments(user_id,series_id,page_number,media_key,media_url,visibility)
   select members[n],series_id,1,'fixture-'||n,'/cosmetics/fox.svg','public' from public.chapters where id=chapter returning id into moment;
  for k in 1..4-n loop
   insert into public.moment_likes(user_id,moment_id) values(voters[k],moment) returning id into vote;
   perform public.prestige_manage(reviewer,'review',vote::text,'{"kind":"engagement","enabled":true}','Synthetic fixture review');
  end loop;
 end loop;
 update public.prestige_boards set enabled=true,refreshed=null;
 for n in 1..3 loop
  assert (public.prestige_board('supporter',0,members[n])->>'mine')::int=n;
  assert (public.prestige_board('popular',0,members[n])->>'mine')::int=n;
  assert (public.prestige_access(array[members[n]])->members[n]::text->'labels'->>n::text)=('Top Popular #'||n||' · Top Supporter #'||n);
  perform public.save_atelier_equipment(members[n],jsonb_build_object('avatarDecorationId','p-'||(array['supreme','eternal','ascendant'])[n]||'-god-emperor-avatar_decoration',
    'featuredBadgeIds',jsonb_build_array('p-'||(array['supreme','eternal','ascendant'])[n]||'-god-emperor-achievement_badge')),'{}');
 end loop;
end $$;
commit;
