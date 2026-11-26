-- THE UNFINISHED: core schema. Run via `supabase db push` or paste into the SQL editor.
create extension if not exists pgcrypto;

create type project_mode   as enum ('collaboration','takeover','adoption');
create type project_status as enum ('draft','open','in_transfer','resurrected','archived');
create type app_status     as enum ('pending','accepted','rejected','withdrawn');
create type task_status    as enum ('todo','in_progress','review','done');
create type member_role    as enum ('owner','maintainer','contributor');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  bio text check (char_length(bio) <= 600),
  avatar_url text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  github_url text, website_url text, twitter_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table project_categories (
  slug text primary key, label text not null, sort int not null default 0
);
insert into project_categories(slug,label,sort) values
 ('software','Software',1),('websites','Websites',2),('applications','Applications',3),('hardware','Hardware',4),
 ('engineering','Engineering',5),('robotics','Robotics',6),('science','Science',7),('research','Research',8),
 ('design','Design',9),('business','Business',10),('creative','Creative',11),('open-source','Open Source',12),('other','Other',13);

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete restrict,
  original_creator_id uuid not null references profiles(id) on delete restrict,   -- attribution is never overwritten
  title text not null check (char_length(title) between 3 and 120),
  short_description text not null check (char_length(short_description) between 10 and 220),
  description text not null default '' check (char_length(description) <= 20000),
  category text not null references project_categories(slug),
  mode project_mode not null,
  status project_status not null default 'draft',
  completion int not null default 0 check (completion between 0 and 100),
  technologies text[] not null default '{}',
  objectives text,
  problems text,
  abandonment_reason text,
  resources_summary text,
  github_url text, website_url text, demo_url text,
  cover_url text,
  screenshots text[] not null default '{}',
  ownership_declaration boolean not null default false,
  license text,
  usage_rights text,               -- explicit permissions; nothing is assumed free to use
  transfer_conditions text,
  likes_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  resurrected_at timestamptz,
  constraint publish_requires_declaration check (status = 'draft' or ownership_declaration),
  constraint adoption_requires_terms check (status = 'draft' or mode <> 'adoption' or (usage_rights is not null and char_length(usage_rights) > 0 and license is not null))
);
create index projects_status_idx on projects(status, mode);
create index projects_owner_idx on projects(owner_id);
create index projects_category_idx on projects(category);
create index projects_updated_idx on projects(updated_at desc);
create index projects_search_idx on projects using gin (to_tsvector('simple', title || ' ' || short_description || ' ' || description));
create index projects_tech_idx on projects using gin (technologies);

create table project_skills (
  project_id uuid not null references projects(id) on delete cascade,
  skill text not null check (char_length(skill) between 1 and 40),
  primary key (project_id, skill)
);
create index project_skills_skill_idx on project_skills(lower(skill));

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role member_role not null default 'contributor',
  title text,
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on project_members(user_id);

create table collaboration_applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  applicant_id uuid not null references profiles(id) on delete cascade,
  introduction text not null check (char_length(introduction) between 10 and 2000),
  skills text[] not null default '{}',
  experience text not null check (char_length(experience) between 10 and 3000),
  proposed_contribution text not null check (char_length(proposed_contribution) between 10 and 3000),
  portfolio_url text, github_url text,
  status app_status not null default 'pending',
  assigned_role text,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create unique index collab_one_pending on collaboration_applications(project_id, applicant_id) where status = 'pending';

create table takeover_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  applicant_id uuid not null references profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 2000),
  experience text not null check (char_length(experience) between 10 and 3000),
  plans text not null check (char_length(plans) between 10 and 3000),
  direction text not null check (char_length(direction) between 10 and 3000),
  proposed_conditions text,
  status app_status not null default 'pending',
  owner_accepted boolean not null default false,
  applicant_confirmed boolean not null default false,
  agreed_conditions text,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create unique index takeover_one_pending on takeover_proposals(project_id, applicant_id) where status = 'pending';

create table adoption_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  applicant_id uuid not null references profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 2000),
  experience text not null check (char_length(experience) between 10 and 3000),
  plans text not null check (char_length(plans) between 10 and 3000),
  direction text not null check (char_length(direction) between 10 and 3000),
  accepts_terms boolean not null check (accepts_terms),   -- must accept the stated licence/usage terms
  status app_status not null default 'pending',
  owner_accepted boolean not null default false,
  applicant_confirmed boolean not null default false,
  agreed_conditions text,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create unique index adoption_one_pending on adoption_requests(project_id, applicant_id) where status = 'pending';

create table project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 4000),
  status task_status not null default 'todo',
  assignee_id uuid references profiles(id) on delete set null,
  created_by uuid not null references profiles(id),
  position int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index project_tasks_project_idx on project_tasks(project_id, status);

create table project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  due_date date, done boolean not null default false,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  parent_id uuid references project_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  scope text not null default 'public' check (scope in ('public','team')),  -- 'team' = workspace discussion
  created_at timestamptz not null default now()
);
create index project_comments_project_idx on project_comments(project_id, created_at);

create table project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  author_id uuid not null references profiles(id),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) <= 8000),
  created_at timestamptz not null default now()
);

create table project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  uploader_id uuid not null references profiles(id),
  name text not null, storage_path text not null unique,
  mime_type text not null, size_bytes bigint not null check (size_bytes between 1 and 26214400),
  visibility text not null default 'team' check (visibility in ('public','team')),
  created_at timestamptz not null default now()
);

create table project_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  event text not null,   -- created, published, member_joined, ownership_transferred, resurrected ...
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index project_history_project_idx on project_history(project_id, created_at desc);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null, title text not null, body text,
  link text, read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, read, created_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  read boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index messages_pair_idx on messages(project_id, sender_id, recipient_id, created_at);

create table bookmarks (
  user_id uuid not null references profiles(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
create table likes (
  user_id uuid not null references profiles(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
create table follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  following_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
