-- MATH RACING STUDENT ACCOUNTS BY EMAIL
-- Safe additive migration. Run once AFTER schema.sql, anti_cheat.sql,
-- locked_exam.sql and strategy_mode.sql. Does not delete existing answers.
create extension if not exists pgcrypto;

alter table public.race_players
  add column if not exists student_user_id uuid references auth.users(id) on delete set null,
  add column if not exists email text;

-- Old uniqueness by name prevents two different students with identical names.
alter table public.race_players
  drop constraint if exists race_players_event_id_name_key;

create unique index if not exists race_players_event_student_user_key
  on public.race_players(event_id, student_user_id)
  where student_user_id is not null;

create index if not exists race_players_email_idx
  on public.race_players(lower(email))
  where email is not null;

create table if not exists public.student_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  class_name text not null,
  school text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.student_profiles enable row level security;
revoke all on public.student_profiles from anon, authenticated;
grant all on public.student_profiles to service_role;

create or replace function public.sync_student_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.raw_user_meta_data->>'role','') = 'student' then
    insert into public.student_profiles(user_id,email,full_name,class_name,school)
    values (
      new.id,
      lower(new.email),
      coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''), split_part(new.email,'@',1)),
      coalesce(nullif(trim(new.raw_user_meta_data->>'class_name'),''),'Belum diisi'),
      coalesce(nullif(trim(new.raw_user_meta_data->>'school'),''),'Belum diisi')
    )
    on conflict(user_id) do update set
      email=excluded.email,
      full_name=excluded.full_name,
      class_name=excluded.class_name,
      school=excluded.school,
      updated_at=now();
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_student_profile_sync on auth.users;
create trigger on_auth_student_profile_sync
after insert or update of email, raw_user_meta_data on auth.users
for each row execute function public.sync_student_profile_from_auth();

-- Existing teachers who already own events are automatically authorized to
-- create student accounts through the server-side Edge Function.
create table if not exists public.teacher_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
insert into public.teacher_access(user_id)
select distinct teacher_id from public.racing_events where teacher_id is not null
on conflict(user_id) do nothing;
alter table public.teacher_access enable row level security;
revoke all on public.teacher_access from anon, authenticated;
grant all on public.teacher_access to service_role;

-- Server-verified teacher role. A public student sign-up cannot grant teacher privileges.
create or replace function public.is_teacher_account()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists(select 1 from public.teacher_access where user_id=auth.uid());
$$;
revoke all on function public.is_teacher_account() from public, anon;
grant execute on function public.is_teacher_account() to authenticated;

drop policy if exists "teachers manage own events" on public.racing_events;
create policy "teachers manage own events" on public.racing_events
for all to authenticated
using (teacher_id=auth.uid() and public.is_teacher_account())
with check (teacher_id=auth.uid() and public.is_teacher_account());

drop policy if exists "teachers manage questions for own events" on public.race_questions;
create policy "teachers manage questions for own events" on public.race_questions
for all to authenticated
using (exists(select 1 from public.racing_events e where e.id=event_id and e.teacher_id=auth.uid()) and public.is_teacher_account())
with check (exists(select 1 from public.racing_events e where e.id=event_id and e.teacher_id=auth.uid()) and public.is_teacher_account());

drop policy if exists "teacher view players" on public.race_players;
create policy "teacher view players" on public.race_players
for select to authenticated
using (exists(select 1 from public.racing_events e where e.id=event_id and e.teacher_id=auth.uid()) and public.is_teacher_account());

drop policy if exists "teacher view answers" on public.race_answers;
create policy "teacher view answers" on public.race_answers
for select to authenticated
using (exists(select 1 from public.race_players p join public.racing_events e on e.id=p.event_id where p.id=player_id and e.teacher_id=auth.uid()) and public.is_teacher_account());

drop policy if exists "teachers view race violations" on public.race_violations;
create policy "teachers view race violations" on public.race_violations
for select to authenticated
using (exists(select 1 from public.racing_events e where e.id=race_violations.event_id and e.teacher_id=auth.uid()) and public.is_teacher_account());

-- New authenticated RPC: email/account identity, never name-only matching.
create or replace function public.join_race(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_meta jsonb;
  v_name text;
  v_class text;
  v_school text;
  v_token text;
  e public.racing_events;
  p public.race_players;
  v_resumed boolean := false;
begin
  if v_uid is null then raise exception 'Silakan login menggunakan akun siswa terlebih dahulu'; end if;

  select lower(email), raw_user_meta_data
    into v_email, v_meta
  from auth.users where id=v_uid;
  if v_email is null then raise exception 'Email akun tidak ditemukan'; end if;
  if coalesce(v_meta->>'role','') <> 'student' then
    raise exception 'Akun ini bukan akun siswa. Silakan gunakan menu login guru.';
  end if;

  v_name := coalesce(nullif(trim(v_meta->>'full_name'),''), split_part(v_email,'@',1));
  v_class := coalesce(nullif(trim(v_meta->>'class_name'),''),'Belum diisi');
  v_school := coalesce(nullif(trim(v_meta->>'school'),''),'Belum diisi');

  select * into e from public.racing_events where code=upper(trim(p_code));
  if not found then raise exception 'Kode balapan tidak ditemukan'; end if;
  if e.status not in ('waiting','active') then raise exception 'Event sudah ditutup'; end if;

  v_token := encode(gen_random_bytes(32),'hex');

  select * into p
  from public.race_players
  where event_id=e.id and student_user_id=v_uid
  for update;

  if found then
    v_resumed := true;
    update public.race_players
      set name=v_name, email=v_email, class_name=v_class, school=v_school,
          session_token_hash=encode(digest(v_token,'sha256'),'hex')
    where id=p.id
    returning * into p;
  else
    insert into public.race_players(
      event_id, student_user_id, email, name, class_name, school,
      session_token_hash, status, current_question_index, current_question_started_at
    ) values (
      e.id, v_uid, v_email, v_name, v_class, v_school,
      encode(digest(v_token,'sha256'),'hex'), 'playing', 0, now()
    )
    returning * into p;
  end if;

  return jsonb_build_object(
    'player', to_jsonb(p)-'session_token_hash',
    'session_token', v_token,
    'resumed', v_resumed,
    'event', jsonb_build_object(
      'id',e.id,'title',e.title,'status',e.status,'code',e.code,
      'anti_cheat_enabled',e.anti_cheat_enabled,'strict_mode',e.strict_mode,
      'require_fullscreen',e.require_fullscreen,'log_focus_changes',e.log_focus_changes,
      'question_time_limit_seconds',e.question_time_limit_seconds,
      'game_mode',e.game_mode,'total_duration_minutes',e.total_duration_minutes,
      'turbo_quota',e.turbo_quota,'atraksi_quota',e.atraksi_quota,
      'kecepatan_quota',e.kecepatan_quota,
      'turbo_time_limit_seconds',e.turbo_time_limit_seconds,
      'atraksi_time_limit_seconds',e.atraksi_time_limit_seconds,
      'kecepatan_time_limit_seconds',e.kecepatan_time_limit_seconds,
      'race_started_at',e.race_started_at,'race_ends_at',e.race_ends_at
    )
  );
end;
$$;

-- Disable the previous name-only RPC; keep it defined for rollback/reference.
revoke all on function public.join_race(text,text,text,text) from public, anon, authenticated;
revoke all on function public.join_race(text) from public;
grant execute on function public.join_race(text) to authenticated;

-- Only server-side code using service_role may read these authorization records.
