-- Run after 00_stub.sql + migrations. Each check raises on failure. Usage: psql -v ON_ERROR_STOP=1 -f this
\set ON_ERROR_STOP on
create or replace function as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  execute case when u is null then 'set role anon' else 'set role authenticated' end;
end $$;
grant execute on function as_user to public;
create or replace function assert(ok boolean, msg text) returns void language plpgsql as $$ begin if not ok then raise exception 'FAIL: %', msg; end if; end $$;
grant execute on function assert to public;
create or replace function expect_error(sql text, msg text) returns void language plpgsql as $$
declare failed boolean := false;
begin
  begin execute sql; exception when others then failed := true; end;
  if not failed then raise exception 'FAIL (expected error): %', msg; end if;
end $$;
grant execute on function expect_error to public;

reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','alice@x.io','{"username":"alice"}'),
 ('00000000-0000-0000-0000-00000000000b','bob@x.io','{"username":"bob"}'),
 ('00000000-0000-0000-0000-00000000000c','carol@x.io','{"username":"carol"}'),
 ('00000000-0000-0000-0000-00000000000d','dave@x.io','{}');
select assert((select count(*) from profiles) = 4, 'profiles auto-created');
select assert((select username from profiles where id='00000000-0000-0000-0000-00000000000d') = 'dave', 'username fallback from email');

-- alice publishes three projects (one per mode) and a draft
select as_user('00000000-0000-0000-0000-00000000000a');
insert into projects(id,owner_id,original_creator_id,title,short_description,category,mode,status,ownership_declaration,license,usage_rights) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','Collab App','An app that needs more hands','software','collaboration','open',true,null,null),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','Takeover Site','A website to hand over','websites','takeover','open',true,null,null),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','Adoptable Bot','An abandoned robot project','robotics','adoption','open',true,'MIT','Free to fork and continue'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','Secret Draft','Not ready to be seen yet','other','collaboration','draft',false,null,null);
select assert((select original_creator_id from projects where id='10000000-0000-0000-0000-000000000001') = '00000000-0000-0000-0000-00000000000a', 'original creator forced to owner (cannot be spoofed)');
select assert((select count(*) from project_members where role='owner') = 4, 'owner auto-added as member');
select expect_error($$insert into projects(owner_id,title,short_description,category,mode,status,ownership_declaration) values ('00000000-0000-0000-0000-00000000000a','Bad adoption','No terms were set here','other','adoption','open',true)$$, 'adoption without licence/usage terms is rejected');
select expect_error($$insert into projects(owner_id,title,short_description,category,mode,status,ownership_declaration) values ('00000000-0000-0000-0000-00000000000a','No declaration','Missing ownership claim','other','collaboration','open',false)$$, 'publishing without ownership declaration is rejected');
select expect_error($$update projects set owner_id='00000000-0000-0000-0000-00000000000b' where id='10000000-0000-0000-0000-000000000001'$$, 'owner cannot reassign ownership directly');
select expect_error($$update projects set status='resurrected' where id='10000000-0000-0000-0000-000000000002'$$, 'owner cannot fake resurrection');

-- drafts are private
select as_user('00000000-0000-0000-0000-00000000000b');
select assert((select count(*) from projects) = 3, 'bob sees 3 published projects, not the draft');
select as_user(null);
select assert((select count(*) from projects) = 3, 'anon sees only published projects');
select expect_error($$insert into projects(owner_id,title,short_description,category,mode) values ('00000000-0000-0000-0000-00000000000b','Anon hack','should not be possible','other','collaboration')$$, 'anon cannot insert');

-- collaboration flow
select as_user('00000000-0000-0000-0000-00000000000b');
insert into collaboration_applications(project_id,applicant_id,introduction,skills,experience,proposed_contribution)
 values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','Hello I am Bob','{react}','Five years of experience','I will build the UI');
select expect_error($$insert into collaboration_applications(project_id,applicant_id,introduction,experience,proposed_contribution) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','duplicate request here','long enough exp','long enough contribution')$$, 'duplicate pending application rejected');
select expect_error($$insert into takeover_proposals(project_id,applicant_id,reason,experience,plans,direction) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','wrong mode reason','long enough exp','long enough plans','long enough direction')$$, 'takeover proposal on a collaboration project rejected');
select expect_error($$insert into collaboration_applications(project_id,applicant_id,introduction,experience,proposed_contribution) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','spoofing carol here','long enough exp','long enough contribution')$$, 'cannot apply as someone else');
-- privacy of applications
select as_user('00000000-0000-0000-0000-00000000000c');
select assert((select count(*) from collaboration_applications) = 0, 'carol cannot read bob''s application');
select expect_error($$select decide_collaboration((select id from collaboration_applications limit 1) , true)$$, 'non-owner cannot decide (also nothing visible)');
select as_user('00000000-0000-0000-0000-00000000000a');
select assert((select count(*) from collaboration_applications) = 1, 'owner can read application');
select assert((select count(*) from notifications where user_id='00000000-0000-0000-0000-00000000000a' and kind='request') = 1, 'owner notified of request');
select decide_collaboration((select id from collaboration_applications limit 1), true, 'Frontend lead');
select assert((select role from project_members where user_id='00000000-0000-0000-0000-00000000000b' and project_id='10000000-0000-0000-0000-000000000001') = 'contributor', 'accepted applicant became member');
select expect_error($$select decide_collaboration((select id from collaboration_applications limit 1), false)$$, 'cannot decide twice');
select as_user('00000000-0000-0000-0000-00000000000b');
select assert((select count(*) from notifications where kind='accepted') = 1, 'applicant notified of acceptance');

-- workspace access: member vs outsider
insert into project_tasks(project_id,title,created_by) values ('10000000-0000-0000-0000-000000000001','Build login','00000000-0000-0000-0000-00000000000b');
update project_tasks set status='in_progress';
select assert((select status from project_tasks limit 1) = 'in_progress', 'member can move tasks');
insert into project_comments(project_id,author_id,body,scope) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','Team only note','team');
select as_user('00000000-0000-0000-0000-00000000000c');
select assert((select count(*) from project_tasks) = 0, 'outsider cannot see tasks');
select assert((select count(*) from project_comments where scope='team') = 0, 'outsider cannot see team discussion');
select expect_error($$insert into project_tasks(project_id,title,created_by) values ('10000000-0000-0000-0000-000000000001','Intrusion','00000000-0000-0000-0000-00000000000c')$$, 'outsider cannot create tasks');
select expect_error($$insert into project_comments(project_id,author_id,body,scope) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','sneaky','team')$$, 'outsider cannot write in team scope');
insert into project_comments(project_id,author_id,body) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','Public comment is fine');
select assert((select count(*) from project_comments) = 1, 'public comments visible to anyone');

-- takeover flow with explicit two-step transfer
select as_user('00000000-0000-0000-0000-00000000000c');
insert into takeover_proposals(project_id,applicant_id,reason,experience,plans,direction) values ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c','I love this site','Ten years of web work','Rebuild the CMS','Make it a community site');
update takeover_proposals set owner_accepted=true, status='accepted';
select assert((select status from takeover_proposals limit 1) = 'pending' and not (select owner_accepted from takeover_proposals limit 1), 'applicant cannot self-approve (no update policy, 0 rows)');
select expect_error($$select confirm_transfer('takeover',(select id from takeover_proposals limit 1))$$, 'cannot confirm before owner agrees');
select as_user('00000000-0000-0000-0000-00000000000b');
select assert((select count(*) from takeover_proposals) = 0, 'unrelated user cannot see proposals');
select expect_error($$select owner_decide_transfer('takeover',(select id from takeover_proposals limit 1), true,'x')$$, 'non-owner cannot accept');
select as_user('00000000-0000-0000-0000-00000000000a');
select expect_error($$select owner_decide_transfer('takeover',(select id from takeover_proposals limit 1), true, 'short')$$, 'owner must state explicit conditions');
select owner_decide_transfer('takeover',(select id from takeover_proposals limit 1), true, 'Carol keeps credit to Alice and the MIT licence.');
select assert((select owner_id from projects where id='10000000-0000-0000-0000-000000000002') = '00000000-0000-0000-0000-00000000000a', 'ownership unchanged until applicant confirms');
select as_user('00000000-0000-0000-0000-00000000000c');
select confirm_transfer('takeover',(select id from takeover_proposals limit 1));
select as_user('00000000-0000-0000-0000-00000000000b');
select assert((select owner_id from projects where id='10000000-0000-0000-0000-000000000002') = '00000000-0000-0000-0000-00000000000c', 'ownership transferred to carol');
select assert((select original_creator_id from projects where id='10000000-0000-0000-0000-000000000002') = '00000000-0000-0000-0000-00000000000a', 'original creator attribution preserved');
select assert((select status from projects where id='10000000-0000-0000-0000-000000000002') = 'resurrected', 'status resurrected');
select assert((select details->>'agreed_conditions' from project_history where event='ownership_transferred' and project_id='10000000-0000-0000-0000-000000000002') like 'Carol keeps%', 'history records conditions, previous/new owner, date');
select assert((select details ? 'transfer_date' and details ? 'previous_owner' and details ? 'new_owner' from project_history where event='ownership_transferred' limit 1), 'history has all transfer fields');
select as_user('00000000-0000-0000-0000-00000000000a');
select assert((select role from project_members where project_id='10000000-0000-0000-0000-000000000002' and user_id='00000000-0000-0000-0000-00000000000a') = 'contributor', 'previous owner demoted, not erased');
update projects set title='Still mine' where id='10000000-0000-0000-0000-000000000002';
select assert((select title from projects where id='10000000-0000-0000-0000-000000000002') = 'Takeover Site', 'previous owner can no longer edit');


select as_user('00000000-0000-0000-0000-00000000000c');
select expect_error($$update projects set status='open' where id='10000000-0000-0000-0000-000000000002'$$, 'resurrected project cannot be reopened');
-- adoption flow: must accept terms
select as_user('00000000-0000-0000-0000-00000000000d');
select expect_error($$insert into adoption_requests(project_id,applicant_id,reason,experience,plans,direction,accepts_terms) values ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000d','I want to revive it','Robotics lab','Finish firmware','New chassis',false)$$, 'adoption requires accepting the stated terms');
insert into adoption_requests(project_id,applicant_id,reason,experience,plans,direction,accepts_terms) values ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000d','I want to revive it','Robotics lab','Finish firmware','New chassis',true);
select as_user('00000000-0000-0000-0000-00000000000a');
select owner_decide_transfer('adoption',(select id from adoption_requests limit 1), true, 'Dave must keep the MIT licence and credit Alice.');
select as_user('00000000-0000-0000-0000-00000000000d');
select confirm_transfer('adoption',(select id from adoption_requests limit 1));
select assert((select owner_id from projects where id='10000000-0000-0000-0000-000000000003') = '00000000-0000-0000-0000-00000000000d', 'adoption transferred');
select assert((select count(*) from project_history where project_id='10000000-0000-0000-0000-000000000003') >= 3, 'development history preserved and extended');

-- owner rejection, withdraw
select as_user('00000000-0000-0000-0000-00000000000c');
insert into collaboration_applications(project_id,applicant_id,introduction,experience,proposed_contribution) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','Carol wants in','Some experience here','Writing docs for you');
select withdraw_request('collaboration',(select id from collaboration_applications where applicant_id='00000000-0000-0000-0000-00000000000c' limit 1));
select assert((select status from collaboration_applications where applicant_id='00000000-0000-0000-0000-00000000000c') = 'withdrawn', 'withdraw works');
select expect_error($$select withdraw_request('collaboration',(select id from collaboration_applications where applicant_id='00000000-0000-0000-0000-00000000000c' limit 1))$$, 'cannot withdraw twice');

-- messaging only between project owner and a related party
select as_user('00000000-0000-0000-0000-00000000000a');
insert into messages(project_id,sender_id,recipient_id,body) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','Welcome aboard');
select expect_error($$insert into messages(project_id,sender_id,recipient_id,body) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000d','Unrelated user')$$, 'cannot message unrelated users');
select as_user('00000000-0000-0000-0000-00000000000d');
select assert((select count(*) from messages) = 0, 'messages are private');
select as_user('00000000-0000-0000-0000-00000000000b');
select assert((select count(*) from messages) = 1 and (select count(*) from notifications where kind='message') = 1, 'recipient sees message and notification');

-- likes / bookmarks / follows / notifications privacy
select assert((select count(*) from notifications where user_id <> '00000000-0000-0000-0000-00000000000b') = 0, 'cannot read others'' notifications');
insert into likes(user_id,project_id) values ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000001');
select assert((select likes_count from projects where id='10000000-0000-0000-0000-000000000001') = 1, 'like counter maintained');
select expect_error($$insert into likes(user_id,project_id) values ('00000000-0000-0000-0000-00000000000c','10000000-0000-0000-0000-000000000001')$$, 'cannot like as someone else');
delete from likes;
select assert((select likes_count from projects where id='10000000-0000-0000-0000-000000000001') = 0, 'unlike decrements');
insert into bookmarks(user_id,project_id) values ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000001');
insert into follows(follower_id,following_id) values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a');
select expect_error($$insert into follows(follower_id,following_id) values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000b')$$, 'cannot follow self');
select as_user('00000000-0000-0000-0000-00000000000c');
select assert((select count(*) from bookmarks) = 0, 'bookmarks are private');

-- profile edit only own
select as_user('00000000-0000-0000-0000-00000000000b');
update profiles set bio='hi' where id='00000000-0000-0000-0000-00000000000a';
select assert((select bio from profiles where id='00000000-0000-0000-0000-00000000000a') is null, 'cannot edit other profiles');
update profiles set bio='my bio' where id='00000000-0000-0000-0000-00000000000b';
select assert((select bio from profiles where id='00000000-0000-0000-0000-00000000000b') = 'my bio', 'can edit own profile');

-- stats and deletion
select as_user(null);
select assert((select (community_stats()->>'resurrected')::int) = 2, 'stats: 2 resurrected');
select assert((select (community_stats()->>'projects')::int) = 3, 'stats count only published');
select as_user('00000000-0000-0000-0000-00000000000b');
delete from projects where id='10000000-0000-0000-0000-000000000001';
select assert((select count(*) from projects where id='10000000-0000-0000-0000-000000000001') = 1, 'non-owner cannot delete');
select as_user('00000000-0000-0000-0000-00000000000a');
delete from projects where id='10000000-0000-0000-0000-000000000001';
select assert((select count(*) from projects where id='10000000-0000-0000-0000-000000000001') = 0, 'owner can delete');

-- rate limit
select expect_error($q$do $b$ begin for i in 1..12 loop insert into projects(owner_id,title,short_description,category,mode) values ('00000000-0000-0000-0000-00000000000a','Spam '||i,'spam spam spam spam','other','collaboration'); end loop; end $b$$q$, 'project creation rate limit');
reset role;
select 'ALL DATABASE TESTS PASSED' as result;
