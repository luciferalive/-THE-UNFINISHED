-- Helpers, triggers, workflow functions and Row Level Security.

create or replace function is_owner(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = pid and owner_id = auth.uid()) $$;

create or replace function is_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = pid and owner_id = auth.uid())
      or exists (select 1 from project_members where project_id = pid and user_id = auth.uid()) $$;

create or replace function project_visible(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p where p.id = pid and (p.status <> 'draft' or is_member(p.id))) $$;

create or replace function notify(uid uuid, k text, t text, b text, l text) returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, kind, title, body, link) values (uid, k, t, b, l) $$;

create or replace function log_history(pid uuid, actor uuid, ev text, det jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into project_history(project_id, actor_id, event, details) values (pid, actor, ev, det) $$;

-- ---------- spam protection: per-user hourly insert limits ----------
create or replace function rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int := tg_argv[0]::int; col text := tg_argv[1]; n int;
begin
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - interval ''1 hour''', tg_table_schema, tg_table_name, col)
    into n using (to_jsonb(new) ->> col)::uuid;
  if n >= lim then raise exception 'Rate limit exceeded: please slow down and try again later' using errcode = 'P0001'; end if;
  return new;
end $$;

create trigger rl_projects before insert on projects for each row execute function rate_limit(10, 'owner_id');
create trigger rl_comments before insert on project_comments for each row execute function rate_limit(40, 'author_id');
create trigger rl_collab before insert on collaboration_applications for each row execute function rate_limit(15, 'applicant_id');
create trigger rl_takeover before insert on takeover_proposals for each row execute function rate_limit(10, 'applicant_id');
create trigger rl_adopt before insert on adoption_requests for each row execute function rate_limit(10, 'applicant_id');
create trigger rl_messages before insert on messages for each row execute function rate_limit(60, 'sender_id');

-- ---------- profiles from auth ----------
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; uname text;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1), 'user'), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := base || 'user'; end if;
  uname := left(base, 18);
  while exists (select 1 from profiles where username = uname) loop
    uname := left(base, 18) || substr(md5(random()::text), 1, 5);
  end loop;
  insert into profiles(id, username, display_name) values (new.id, uname, coalesce(new.raw_user_meta_data ->> 'display_name', uname));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ---------- projects ----------
create or replace function projects_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.original_creator_id := new.owner_id;
    new.likes_count := 0; new.resurrected_at := null;
    if new.status not in ('draft','open') then new.status := 'open'; end if;
  else
    if coalesce(current_setting('app.internal', true), '') <> 'on' then
      -- clients may not alter ownership, attribution, counters or resurrection state
      if new.owner_id <> old.owner_id or new.original_creator_id <> old.original_creator_id
         or new.likes_count <> old.likes_count or new.resurrected_at is distinct from old.resurrected_at
         or new.status in ('in_transfer','resurrected') and new.status <> old.status then
        raise exception 'Ownership and resurrection state can only change through the transfer process';
      end if;
      if old.status = 'resurrected' and new.status in ('draft','open') then
        raise exception 'A resurrected project cannot be reopened or unpublished';
      end if;
      if old.status in ('resurrected') and new.mode <> old.mode then
        raise exception 'Mode cannot change after a project is resurrected';
      end if;
    end if;
    new.updated_at := now();
  end if;
  if new.status <> 'draft' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger projects_before_ins before insert on projects for each row execute function projects_before();
create trigger projects_before_upd before update on projects for each row execute function projects_before();

create or replace function projects_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into project_members(project_id, user_id, role, title) values (new.id, new.owner_id, 'owner', 'Creator');
  perform log_history(new.id, new.owner_id, 'created', jsonb_build_object('mode', new.mode));
  if new.status <> 'draft' then perform log_history(new.id, new.owner_id, 'published', '{}'); end if;
  return new;
end $$;
create trigger projects_after_ins after insert on projects for each row execute function projects_after_insert();

create or replace function projects_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'draft' and new.status <> 'draft' then perform log_history(new.id, auth.uid(), 'published', '{}'); end if;
  return new;
end $$;
create trigger projects_after_upd after update on projects for each row execute function projects_after_update();

create or replace function bump_likes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.internal', 'on', true);
  if tg_op = 'INSERT' then update projects set likes_count = likes_count + 1 where id = new.project_id;
  else update projects set likes_count = greatest(likes_count - 1, 0) where id = old.project_id; end if;
  perform set_config('app.internal', 'off', true);
  return null;
end $$;
create trigger likes_count_ins after insert on likes for each row execute function bump_likes();
create trigger likes_count_del after delete on likes for each row execute function bump_likes();

-- ---------- application intake rules ----------
create or replace function check_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare p projects; need project_mode;
begin
  need := case tg_table_name when 'collaboration_applications' then 'collaboration' when 'takeover_proposals' then 'takeover' else 'adoption' end;
  select * into p from projects where id = new.project_id;
  if p.id is null or p.status <> 'open' then raise exception 'This project is not open for requests'; end if;
  if p.mode <> need then raise exception 'This project does not accept % requests', need; end if;
  if p.owner_id = new.applicant_id then raise exception 'You cannot apply to your own project'; end if;
  if need = 'collaboration' and exists (select 1 from project_members where project_id = p.id and user_id = new.applicant_id) then
    raise exception 'You are already a member of this project'; end if;
  return new;
end $$;
create trigger chk_collab before insert on collaboration_applications for each row execute function check_application();
create trigger chk_takeover before insert on takeover_proposals for each row execute function check_application();
create trigger chk_adopt before insert on adoption_requests for each row execute function check_application();

create or replace function notify_new_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare p projects; who text;
begin
  select * into p from projects where id = new.project_id;
  select coalesce(display_name, username) into who from profiles where id = new.applicant_id;
  perform notify(p.owner_id, 'request', 'New request on ' || p.title, who || ' sent a ' || replace(tg_table_name, '_', ' ') || '.', '/dashboard?tab=incoming');
  perform log_history(p.id, new.applicant_id, 'request_received', jsonb_build_object('type', tg_table_name));
  return new;
end $$;
create trigger ntf_collab after insert on collaboration_applications for each row execute function notify_new_application();
create trigger ntf_takeover after insert on takeover_proposals for each row execute function notify_new_application();
create trigger ntf_adopt after insert on adoption_requests for each row execute function notify_new_application();

create or replace function notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare p projects;
begin
  select * into p from projects where id = new.project_id;
  if p.owner_id <> new.author_id then
    perform notify(p.owner_id, 'comment', 'New comment on ' || p.title, left(new.body, 140), '/projects/' || p.id);
  end if;
  return new;
end $$;
create trigger ntf_comment after insert on project_comments for each row execute function notify_comment();

create or replace function notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; t text;
begin
  select coalesce(display_name, username) into who from profiles where id = new.sender_id;
  select title into t from projects where id = new.project_id;
  perform notify(new.recipient_id, 'message', 'Message from ' || who, left(new.body, 140) || ' (' || t || ')', '/dashboard?tab=messages');
  return new;
end $$;
create trigger ntf_message after insert on messages for each row execute function notify_message();

create or replace function notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.following_id, 'follow', 'New follower', (select coalesce(display_name, username) from profiles where id = new.follower_id) || ' followed you.', '/u/' || (select username from profiles where id = new.follower_id));
  return new;
end $$;
create trigger ntf_follow after insert on follows for each row execute function notify_follow();

create or replace function can_message(pid uuid, a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p where p.id = pid and (p.owner_id = a or p.owner_id = b))
     and (select count(*) from (
            select applicant_id u from collaboration_applications where project_id = pid
            union select applicant_id from takeover_proposals where project_id = pid
            union select applicant_id from adoption_requests where project_id = pid
            union select user_id from project_members where project_id = pid
            union select owner_id from projects where id = pid) s where u in (a, b)) = 2 $$;

-- ---------- workflow functions (all authorization checks live here, in the database) ----------
create or replace function decide_collaboration(app_id uuid, accept boolean, member_role_title text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a collaboration_applications; p projects;
begin
  select * into a from collaboration_applications where id = app_id for update;
  if a.id is null then raise exception 'Application not found'; end if;
  select * into p from projects where id = a.project_id;
  if p.owner_id <> auth.uid() then raise exception 'Only the project owner can decide applications'; end if;
  if a.status <> 'pending' then raise exception 'This application was already decided'; end if;
  update collaboration_applications set status = case when accept then 'accepted' else 'rejected' end::app_status,
         decided_at = now(), assigned_role = case when accept then member_role_title end where id = app_id;
  if accept then
    insert into project_members(project_id, user_id, role, title) values (p.id, a.applicant_id, 'contributor', member_role_title)
      on conflict do nothing;
    perform log_history(p.id, auth.uid(), 'member_joined', jsonb_build_object('user_id', a.applicant_id, 'title', member_role_title));
    perform notify(a.applicant_id, 'accepted', 'You joined ' || p.title, 'Your application was accepted. The workspace is open to you.', '/projects/' || p.id || '/workspace');
  else
    perform notify(a.applicant_id, 'rejected', 'Application declined: ' || p.title, 'The owner declined your application.', '/dashboard?tab=applications');
  end if;
end $$;

create or replace function set_member_role(pid uuid, uid uuid, new_role member_role, new_title text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(pid) then raise exception 'Only the owner can assign roles'; end if;
  if new_role = 'owner' then raise exception 'Ownership changes only through the transfer process'; end if;
  update project_members set role = new_role, title = new_title where project_id = pid and user_id = uid and role <> 'owner';
  perform notify(uid, 'role', 'Your role changed', coalesce(new_title, new_role::text), '/projects/' || pid || '/workspace');
end $$;

create or replace function withdraw_request(kind text, rid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if kind = 'collaboration' then update collaboration_applications set status = 'withdrawn', decided_at = now() where id = rid and applicant_id = auth.uid() and status = 'pending';
  elsif kind = 'takeover' then update takeover_proposals set status = 'withdrawn', decided_at = now() where id = rid and applicant_id = auth.uid() and status = 'pending';
  elsif kind = 'adoption' then update adoption_requests set status = 'withdrawn', decided_at = now() where id = rid and applicant_id = auth.uid() and status = 'pending';
  else raise exception 'Unknown request type'; end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing to withdraw'; end if;
end $$;

-- Step 1 of a transfer: the owner agrees (or rejects) and states the conditions.
create or replace function owner_decide_transfer(kind text, rid uuid, accept boolean, conditions text default null)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid; appl uuid; st app_status; own boolean; p projects;
begin
  if kind = 'takeover' then select project_id, applicant_id, status, owner_accepted into pid, appl, st, own from takeover_proposals where id = rid for update;
  elsif kind = 'adoption' then select project_id, applicant_id, status, owner_accepted into pid, appl, st, own from adoption_requests where id = rid for update;
  else raise exception 'Unknown request type'; end if;
  if pid is null then raise exception 'Request not found'; end if;
  select * into p from projects where id = pid;
  if p.owner_id <> auth.uid() then raise exception 'Only the current owner can decide'; end if;
  if st <> 'pending' then raise exception 'This request was already decided'; end if;
  if accept and (conditions is null or char_length(trim(conditions)) < 10) then
    raise exception 'State the transfer conditions explicitly (at least 10 characters)'; end if;
  if kind = 'takeover' then
    update takeover_proposals set owner_accepted = accept, agreed_conditions = case when accept then conditions end,
      status = case when accept then 'pending' else 'rejected' end::app_status, decided_at = case when accept then null else now() end where id = rid;
  else
    update adoption_requests set owner_accepted = accept, agreed_conditions = case when accept then conditions end,
      status = case when accept then 'pending' else 'rejected' end::app_status, decided_at = case when accept then null else now() end where id = rid;
  end if;
  if accept then
    perform notify(appl, 'transfer_offer', 'Transfer terms ready: ' || p.title, 'The owner agreed in principle. Review the conditions and confirm to complete the transfer.', '/dashboard?tab=proposals');
  else
    perform notify(appl, 'rejected', 'Request declined: ' || p.title, 'The owner declined your ' || kind || ' request.', '/dashboard?tab=proposals');
  end if;
end $$;

-- Step 2: the applicant explicitly confirms the agreed conditions; ownership is transferred.
create or replace function confirm_transfer(kind text, rid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid; appl uuid; st app_status; own boolean; cond text; p projects; prev uuid;
begin
  if kind = 'takeover' then select project_id, applicant_id, status, owner_accepted, agreed_conditions into pid, appl, st, own, cond from takeover_proposals where id = rid for update;
  elsif kind = 'adoption' then select project_id, applicant_id, status, owner_accepted, agreed_conditions into pid, appl, st, own, cond from adoption_requests where id = rid for update;
  else raise exception 'Unknown request type'; end if;
  if pid is null then raise exception 'Request not found'; end if;
  if appl <> auth.uid() then raise exception 'Only the applicant can confirm'; end if;
  if st <> 'pending' or not own then raise exception 'The owner has not agreed to transfer terms yet'; end if;
  select * into p from projects where id = pid for update;
  if p.status <> 'open' then raise exception 'Project is not open for transfer'; end if;
  prev := p.owner_id;

  perform set_config('app.internal', 'on', true);
  update projects set owner_id = appl, status = 'resurrected', resurrected_at = now() where id = pid;
  perform set_config('app.internal', 'off', true);

  update project_members set role = 'contributor', title = 'Previous owner' where project_id = pid and user_id = prev;
  insert into project_members(project_id, user_id, role, title) values (pid, appl, 'owner', 'Owner')
    on conflict (project_id, user_id) do update set role = 'owner', title = 'Owner';
  if kind = 'takeover' then update takeover_proposals set status = 'accepted', applicant_confirmed = true, decided_at = now() where id = rid;
  else update adoption_requests set status = 'accepted', applicant_confirmed = true, decided_at = now() where id = rid; end if;

  -- close every other pending request on this project
  update takeover_proposals set status = 'rejected', decided_at = now() where project_id = pid and status = 'pending' and id <> rid;
  update adoption_requests set status = 'rejected', decided_at = now() where project_id = pid and status = 'pending' and id <> rid;
  update collaboration_applications set status = 'rejected', decided_at = now() where project_id = pid and status = 'pending';

  perform log_history(pid, auth.uid(), 'ownership_transferred', jsonb_build_object(
    'kind', kind, 'previous_owner', prev, 'new_owner', appl, 'transfer_date', now(), 'agreed_conditions', cond,
    'original_creator', p.original_creator_id));
  perform notify(prev, 'transferred', p.title || ' was transferred', 'Ownership moved to the new maintainer. You remain credited as original creator.', '/projects/' || pid);
end $$;

create or replace function community_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'projects',     (select count(*) from projects where status <> 'draft'),
    'resurrected',  (select count(*) from projects where status = 'resurrected'),
    'members',      (select count(*) from profiles),
    'collaborators',(select count(*) from project_members where role <> 'owner'),
    'open_requests',(select count(*) from collaboration_applications where status = 'pending')
                  + (select count(*) from takeover_proposals where status = 'pending')
                  + (select count(*) from adoption_requests where status = 'pending')) $$;

revoke all on function decide_collaboration, set_member_role, withdraw_request, owner_decide_transfer, confirm_transfer from public;
grant execute on function decide_collaboration, set_member_role, withdraw_request, owner_decide_transfer, confirm_transfer to authenticated;
grant execute on function community_stats to anon, authenticated;

-- ---------- Row Level Security ----------
alter table profiles enable row level security;
alter table project_categories enable row level security;
alter table projects enable row level security;
alter table project_skills enable row level security;
alter table project_members enable row level security;
alter table collaboration_applications enable row level security;
alter table takeover_proposals enable row level security;
alter table adoption_requests enable row level security;
alter table project_tasks enable row level security;
alter table project_milestones enable row level security;
alter table project_comments enable row level security;
alter table project_updates enable row level security;
alter table project_files enable row level security;
alter table project_history enable row level security;
alter table notifications enable row level security;
alter table messages enable row level security;
alter table bookmarks enable row level security;
alter table likes enable row level security;
alter table follows enable row level security;

create policy profiles_read on profiles for select using (true);
create policy profiles_insert on profiles for insert with check (id = auth.uid());
create policy profiles_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy categories_read on project_categories for select using (true);

create policy projects_read on projects for select using (status <> 'draft' or is_member(id));
create policy projects_insert on projects for insert with check (owner_id = auth.uid());
create policy projects_update on projects for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy projects_delete on projects for delete using (owner_id = auth.uid());

create policy pskills_read on project_skills for select using (project_visible(project_id));
create policy pskills_write on project_skills for all using (is_owner(project_id)) with check (is_owner(project_id));

create policy members_read on project_members for select using (project_visible(project_id));
create policy members_remove on project_members for delete using (
  (is_owner(project_id) and role <> 'owner') or (user_id = auth.uid() and role <> 'owner'));

create policy collab_read on collaboration_applications for select using (applicant_id = auth.uid() or is_owner(project_id));
create policy collab_insert on collaboration_applications for insert with check (applicant_id = auth.uid() and status = 'pending');
create policy takeover_read on takeover_proposals for select using (applicant_id = auth.uid() or is_owner(project_id));
create policy takeover_insert on takeover_proposals for insert with check (applicant_id = auth.uid() and status = 'pending' and not owner_accepted and not applicant_confirmed);
create policy adoption_read on adoption_requests for select using (applicant_id = auth.uid() or is_owner(project_id));
create policy adoption_insert on adoption_requests for insert with check (applicant_id = auth.uid() and status = 'pending' and not owner_accepted and not applicant_confirmed);

create policy tasks_read on project_tasks for select using (is_member(project_id));
create policy tasks_insert on project_tasks for insert with check (is_member(project_id) and created_by = auth.uid());
create policy tasks_update on project_tasks for update using (is_member(project_id)) with check (is_member(project_id));
create policy tasks_delete on project_tasks for delete using (is_owner(project_id) or created_by = auth.uid());

create policy ms_read on project_milestones for select using (project_visible(project_id));
create policy ms_insert on project_milestones for insert with check (is_member(project_id) and created_by = auth.uid());
create policy ms_update on project_milestones for update using (is_member(project_id)) with check (is_member(project_id));
create policy ms_delete on project_milestones for delete using (is_owner(project_id));

create policy comments_read on project_comments for select using (
  (scope = 'public' and project_visible(project_id)) or (scope = 'team' and is_member(project_id)));
create policy comments_insert on project_comments for insert with check (
  author_id = auth.uid() and ((scope = 'public' and project_visible(project_id)) or (scope = 'team' and is_member(project_id))));
create policy comments_delete on project_comments for delete using (author_id = auth.uid() or is_owner(project_id));

create policy updates_read on project_updates for select using (is_member(project_id));
create policy updates_insert on project_updates for insert with check (is_member(project_id) and author_id = auth.uid());
create policy updates_delete on project_updates for delete using (is_owner(project_id) or author_id = auth.uid());

create policy files_read on project_files for select using ((visibility = 'public' and project_visible(project_id)) or is_member(project_id));
create policy files_insert on project_files for insert with check (is_member(project_id) and uploader_id = auth.uid());
create policy files_delete on project_files for delete using (is_owner(project_id) or uploader_id = auth.uid());

create policy history_read on project_history for select using (project_visible(project_id));

create policy notif_read on notifications for select using (user_id = auth.uid());
create policy notif_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on notifications for delete using (user_id = auth.uid());

create policy msg_read on messages for select using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy msg_insert on messages for insert with check (sender_id = auth.uid() and can_message(project_id, sender_id, recipient_id));
create policy msg_update on messages for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create policy bookmarks_all on bookmarks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy likes_read on likes for select using (true);
create policy likes_write on likes for insert with check (user_id = auth.uid() and project_visible(project_id));
create policy likes_del on likes for delete using (user_id = auth.uid());
create policy follows_read on follows for select using (true);
create policy follows_write on follows for insert with check (follower_id = auth.uid());
create policy follows_del on follows for delete using (follower_id = auth.uid());

-- table privileges (Supabase grants these by default; explicit for clarity)
grant usage on schema public to anon, authenticated;
grant select on profiles, project_categories, projects, project_skills, project_members, project_milestones,
  project_comments, project_files, project_history, likes, follows to anon, authenticated;
grant insert, update, delete, select on all tables in schema public to authenticated;
