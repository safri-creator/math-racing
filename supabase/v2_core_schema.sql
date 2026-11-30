-- MATH RACING V2 CORE SCHEMA — ADDITIVE, DOES NOT DROP LEGACY TABLES
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  username text unique,
  nis text,
  full_name text not null,
  role text not null default 'student' check (role in ('super_admin','teacher','student')),
  school_id uuid,
  school_name text,
  class_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  address text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  name text not null,
  grade_level text,
  homeroom_teacher_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique(class_id,student_id)
);
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  school_id uuid references public.schools(id) on delete set null,
  subject text not null default 'Matematika',
  category text not null,
  grade_level text,
  difficulty text not null check(difficulty in ('turbo','atraksi','kecepatan')),
  prompt text not null,
  prompt_image text,
  choices jsonb not null check(jsonb_typeof(choices)='array' and jsonb_array_length(choices)=4),
  correct_index smallint not null check(correct_index between 0 and 3),
  explanation text,
  points integer not null default 10 check(points>=0),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_index smallint not null check(option_index between 0 and 3),
  content text not null,
  unique(question_id,option_index)
);
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id),
  title text not null,
  description text,
  logo_url text,
  organizer text,
  class_id uuid references public.classes(id) on delete set null,
  class_name text,
  code text not null unique,
  status text not null default 'draft' check(status in ('draft','waiting','scheduled','active','paused','finished','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  duration_minutes integer not null default 15 check(duration_minutes>0),
  question_count integer not null default 0,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.event_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position integer not null,
  points integer not null default 10,
  unique(event_id,position),
  unique(event_id,question_id)
);
create table if not exists public.competitions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null,
  status text not null default 'waiting' check(status in ('waiting','active','paused','finished','cancelled')),
  started_at timestamptz,
  finished_at timestamptz,
  result_locked_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.competition_participants (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null,
  score integer not null default 0,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  progress numeric not null default 0,
  status text not null default 'waiting' check(status in ('waiting','playing','finished','disqualified','disconnected')),
  joined_at timestamptz not null default now(),
  finished_at timestamptz,
  unique(competition_id,student_id)
);
create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  participant_id uuid not null references public.competition_participants(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  selected_index smallint not null check(selected_index between 0 and 3),
  is_correct boolean not null,
  elapsed_ms integer not null default 0,
  points_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique(participant_id,question_id)
);
create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  participant_id uuid not null unique references public.competition_participants(id) on delete cascade,
  total_points integer not null default 0,
  tie_break_ms bigint not null default 0,
  final_rank integer,
  locked_at timestamptz
);
create table if not exists public.race_sessions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.competition_participants(id) on delete cascade,
  session_token_hash text not null,
  device_label text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists race_sessions_one_active_per_participant on public.race_sessions(participant_id) where revoked_at is null;
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  event_id uuid references public.events(id) on delete cascade,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.anti_cheat_logs (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid references public.competitions(id) on delete cascade,
  participant_id uuid references public.competition_participants(id) on delete cascade,
  event_type text not null,
  severity text not null default 'info' check(severity in ('info','warning','serious','critical')),
  details jsonb not null default '{}'::jsonb,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.competition_participants(id) on delete cascade,
  certificate_no text not null unique,
  kind text not null check(kind in ('champion_1','champion_2','champion_3','participant','special')),
  pdf_url text,
  qr_payload text not null unique,
  issued_at timestamptz not null default now(),
  issued_by uuid references auth.users(id)
);
create table if not exists public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists questions_category_difficulty_idx on public.questions(category,difficulty);
create index if not exists events_teacher_created_idx on public.events(teacher_id,created_at desc);
create index if not exists competition_participants_rank_idx on public.competition_participants(competition_id,score desc,progress desc);
create index if not exists answers_competition_idx on public.answers(competition_id,created_at);

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path=public,pg_temp
as $$ select role from public.profiles where id=auth.uid(); $$;

create or replace function public.handle_new_profile()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  insert into public.profiles(id,email,username,nis,full_name,role,class_name,school_name)
  values(new.id,lower(new.email),nullif(lower(trim(new.raw_user_meta_data->>'username')),''),
    nullif(trim(new.raw_user_meta_data->>'nis'),''),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),split_part(new.email,'@',1)),
    'student',
    nullif(trim(new.raw_user_meta_data->>'class_name'),''),
    nullif(trim(new.raw_user_meta_data->>'school'),''))
  on conflict(id) do update set email=excluded.email,updated_at=now();
  return new;
end; $$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute function public.handle_new_profile();

alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.events enable row level security;
alter table public.event_questions enable row level security;
alter table public.competitions enable row level security;
alter table public.competition_participants enable row level security;
alter table public.answers enable row level security;
alter table public.scores enable row level security;
alter table public.race_sessions enable row level security;
alter table public.activity_logs enable row level security;
alter table public.anti_cheat_logs enable row level security;
alter table public.certificates enable row level security;
alter table public.certificate_templates enable row level security;
alter table public.notifications enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "profile self read" on public.profiles;
create policy "profile self read" on public.profiles for select to authenticated using(id=auth.uid() or public.current_app_role() in ('teacher','super_admin'));
drop policy if exists "profile self update" on public.profiles;
create policy "profile self update" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
-- Profile owners may edit personal fields only. Role, email, and school assignment
-- remain administrator-managed and cannot be escalated through the browser.
revoke update on public.profiles from authenticated;
grant update(username,full_name,class_name,avatar_url) on public.profiles to authenticated;
drop policy if exists "teacher events owner" on public.events;
create policy "teacher events owner" on public.events for all to authenticated using(teacher_id=auth.uid() or public.current_app_role()='super_admin') with check(teacher_id=auth.uid() or public.current_app_role()='super_admin');
drop policy if exists "event participants own and teacher" on public.competition_participants;
create policy "event participants own and teacher" on public.competition_participants for select to authenticated using(student_id=auth.uid() or exists(select 1 from public.competitions c join public.events e on e.id=c.event_id where c.id=competition_id and e.teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "answers owner and teacher" on public.answers;
create policy "answers owner and teacher" on public.answers for select to authenticated using(exists(select 1 from public.competition_participants p where p.id=participant_id and p.student_id=auth.uid()) or exists(select 1 from public.competitions c join public.events e on e.id=c.event_id where c.id=competition_id and e.teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "notifications own" on public.notifications;
create policy "notifications own" on public.notifications for select to authenticated using(user_id=auth.uid());
