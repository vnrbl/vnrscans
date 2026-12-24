-- Disposable staging fixture. Roll back all additional evidence after assertions.
begin;
do $test$
declare
 uid uuid:=(select user_id from profiles where username='moonriver');
 sid uuid:=(select id from series where slug='fx-alpha-chronicles');
 cid uuid:=(select id from chapters where slug='rank-proof-100');
 ch uuid; first_page uuid; middle_page uuid; last_page uuid; stored numeric[]; prior int;
begin
 assert current_database()='prestige24' and uid is not null and sid is not null;
 select qi into prior from earned_progress where user_id=uid;
 insert into user_library(user_id,series_id) values(uid,sid);
 delete from user_library where user_id=uid and series_id=sid;
 insert into user_library(user_id,series_id) values(uid,sid);
 assert (select qi from earned_progress where user_id=uid)=prior+15,'follow';
 insert into ratings(user_id,series_id,rating) values(uid,sid,4);
 update ratings set rating=5 where user_id=uid and series_id=sid;
 assert (select qi from earned_progress where user_id=uid)=prior+65,'rating';
 insert into comments(user_id,series_id,content) values(uid,sid,'spam');
 assert (select qi from earned_progress where user_id=uid)=prior+65,'short comment';
 insert into comments(user_id,series_id,content) values(uid,sid,'This ending revealed why the previous chapter was set in the distant past.');
 assert (select qi from earned_progress where user_id=uid)=prior+90,'comment';
 update comments set is_hidden=true where user_id=uid;
 delete from ratings where user_id=uid and series_id=sid;
 delete from user_library where user_id=uid and series_id=sid;
 assert (select experience_points from profiles where user_id=uid)=prior,'reversal';
 insert into chapters(series_id,chapter_number,slug,status) values(sid,999999,'image-proof-qa','published') returning id into ch;
 insert into chapter_pages(chapter_id,page_number,image_url) select ch,i,'/cosmetics/fox.svg' from generate_series(1,10)i;
 select id into first_page from chapter_pages where chapter_id=ch and page_number=1;
 select id into middle_page from chapter_pages where chapter_id=ch and page_number=5;
 select id into last_page from chapter_pages where chapter_id=ch and page_number=10;
 assert prestige_checkpoint(uid,ch,'open',now(),true,last_page)='wait';
 assert prestige_checkpoint(uid,ch,'open',now(),true,first_page)='open';
 update prestige_sessions set started=now()-interval '35 seconds' where user_id=uid;
 assert prestige_checkpoint(uid,ch,'middle',now(),true,last_page)='wait';
 assert prestige_checkpoint(uid,ch,'middle',now(),true,middle_page)='middle';
 update prestige_sessions set middle=now()-interval '12 seconds' where user_id=uid;
 assert prestige_checkpoint(uid,ch,'finish',now(),true,first_page)='wait';
 assert prestige_checkpoint(uid,ch,'finish',now(),true,last_page) like 'credited%';
 assert prestige_checkpoint(uid,ch,'finish',now(),true,last_page)='recorded';
 insert into prestige_reads(user_id,chapter_id,series_key,number_key)
 select uid,min(c.id::text)::uuid,sid,c.chapter_number from chapters c join readable_catalog r using(series_id,chapter_number)
 where c.series_id=sid group by c.chapter_number on conflict do nothing;
 perform freeze_finish(uid,sid);
 select episodes into stored from series_finishes where user_id=uid and series_id=sid;
 assert cardinality(stored)>300,'frozen';
 insert into chapters(series_id,chapter_number,slug,status,novel_content) values(sid,1000000,'later-qa','published','A new release') returning id into ch;
 perform freeze_finish(uid,sid);
 assert (select episodes from series_finishes where user_id=uid and series_id=sid)=stored;
 assert (prestige_stats(uid)->>'completedSeries')::int=1;
 -- 70% reading_history alone must never count in get_series_top_cultivators, and 90d cleanup must keep xp_transactions
 insert into reading_history(user_id,series_id,chapter_id,progress,xp_awarded) values(uid,sid,ch,75,false) on conflict do nothing;
 update profiles set profile_visibility='public',show_statistics=true where user_id=uid;
 assert exists(select from get_series_top_cultivators(sid,5) t where t.user_id=uid and t.chapters_read=cardinality(stored) and t.series_qi_collected=cardinality(stored)*50 and t.total_user_qi>=t.series_qi_collected),'top cultivators verified only';
 update xp_transactions set created_at=now()-interval '95 days' where user_id=uid;
 perform cleanup_old_data();
 assert exists(select from xp_transactions where user_id=uid and created_at<now()-interval '90 days'),'xp ledger preserved past 90d';
end $test$;
rollback;
