-- MATH RACING V2 PLATFORM HARDENING
-- Apply AFTER v2_core_schema.sql, v2_security_roles.sql,
-- v2_competition_rpcs.sql and v2_question_timer.sql.
-- Additive migration: legacy V1 tables/data remain untouched.

-- Student school label submitted during registration.
alter table public.profiles
  add column if not exists school_name text;

-- Replace over-broad profile visibility. Students see themselves; teachers see
-- only profiles attached to classes they teach or to their own school; admins see all.
drop policy if exists "profile self read" on public.profiles;
create policy "profile scoped read" on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.current_app_role() = 'super_admin'
  or (
    public.current_app_role() = 'teacher'
    and (
      (school_id is not null and school_id = (select p.school_id from public.profiles p where p.id=auth.uid()))
      or (school_name is not null and school_name = (select p.school_name from public.profiles p where p.id=auth.uid()))
      or exists (
        select 1 from public.class_members cm
        join public.classes cl on cl.id=cm.class_id
        where cm.student_id=profiles.id and cl.homeroom_teacher_id=auth.uid()
      )
    )
  )
);

-- Authenticated students may discover only event summaries that are accepting
-- participants. Drafts and cancelled/finished events remain private.
drop policy if exists "students discover open events" on public.events;
create policy "students discover open events" on public.events
for select to authenticated
using (
  status in ('waiting','scheduled','active')
  or teacher_id=auth.uid()
  or public.current_app_role()='super_admin'
);

-- Ensure a teacher-created event always has one waiting competition, even
-- before the first student joins. The event row lock serializes competition
-- creation so simultaneous first joins cannot create competing live races.
create or replace function public.create_v2_event(
  p_title text,
  p_code text,
  p_description text default null,
  p_class_name text default null,
  p_duration_minutes integer default 15,
  p_config jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  e public.events;
  c public.competitions;
  v_title text := trim(coalesce(p_title,''));
  v_code text := upper(trim(coalesce(p_code,'')));
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role is null or v_role not in ('teacher','super_admin') then raise exception 'Hanya guru yang dapat membuat event'; end if;
  if v_title='' then raise exception 'Nama event wajib diisi'; end if;
  if v_code !~ '^[A-Z0-9]{4,12}$' then raise exception 'Kode event harus 4–12 karakter huruf/angka'; end if;
  if coalesce(p_duration_minutes,0) not between 1 and 240 then raise exception 'Durasi harus 1–240 menit'; end if;
  if coalesce((p_config->>'turbo_quota')::integer,0)<0 or coalesce((p_config->>'atraksi_quota')::integer,0)<0 or coalesce((p_config->>'kecepatan_quota')::integer,0)<0
     or coalesce((p_config->>'turbo_quota')::integer,0)>100 or coalesce((p_config->>'atraksi_quota')::integer,0)>100 or coalesce((p_config->>'kecepatan_quota')::integer,0)>100 then
    raise exception 'Kuota setiap tingkat harus 0–100';
  end if;
  if coalesce((p_config->>'turbo_quota')::integer,0)+coalesce((p_config->>'atraksi_quota')::integer,0)+coalesce((p_config->>'kecepatan_quota')::integer,0)=0 then
    raise exception 'Minimal satu kuota tingkat soal harus lebih dari nol';
  end if;
  if coalesce((p_config->>'turbo_time_limit_seconds')::integer,30) not between 10 and 300
     or coalesce((p_config->>'atraksi_time_limit_seconds')::integer,45) not between 10 and 300
     or coalesce((p_config->>'kecepatan_time_limit_seconds')::integer,60) not between 10 and 300 then
    raise exception 'Batas waktu soal harus 10–300 detik';
  end if;

  insert into public.events(
    teacher_id,title,description,class_name,code,status,duration_minutes,config
  ) values (
    v_uid,v_title,nullif(trim(coalesce(p_description,'')), ''),
    nullif(trim(coalesce(p_class_name,'')), ''),v_code,'waiting',
    p_duration_minutes,coalesce(p_config,'{}'::jsonb)
  ) returning * into e;

  insert into public.competitions(event_id,title,status)
  values(e.id,e.title,'waiting') returning * into c;

  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_uid,e.id,'event_created',jsonb_build_object('competition_id',c.id,'event_code',e.code));

  return jsonb_build_object('event',to_jsonb(e),'competition',to_jsonb(c));
end;
$$;
revoke all on function public.create_v2_event(text,text,text,text,integer,jsonb) from public,anon;
grant execute on function public.create_v2_event(text,text,text,text,integer,jsonb) to authenticated;

-- Recreate join function with a row lock on the event and explicit handling
-- of an existing paused/active competition. No duplicate competition rows.
create or replace function public.join_v2_competition(p_event_code text)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,extensions,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_role text;
  e public.events;
  c public.competitions;
  p public.competition_participants;
begin
  if v_uid is null then raise exception 'Login siswa diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role is distinct from 'student' then raise exception 'Hanya akun siswa yang dapat bergabung'; end if;

  select * into e from public.events where code=upper(trim(p_event_code)) for update;
  if not found then raise exception 'Kode event tidak ditemukan'; end if;
  if e.status not in ('waiting','scheduled','active') then raise exception 'Event tidak menerima peserta'; end if;

  select * into c from public.competitions
  where event_id=e.id and status in ('waiting','active','paused')
  order by created_at desc limit 1 for update;

  if not found then
    insert into public.competitions(event_id,title,status)
    values(e.id,e.title,'waiting') returning * into c;
  end if;

  if c.status in ('finished','cancelled') then raise exception 'Kompetisi telah ditutup'; end if;

  select * into p from public.competition_participants
  where competition_id=c.id and student_id=v_uid for update;

  if c.status='paused' and not found then raise exception 'Kompetisi sedang dijeda dan tidak menerima peserta baru'; end if;

  if not found then
    insert into public.competition_participants(competition_id,student_id,display_name,status)
    select c.id,v_uid,coalesce(nullif(full_name,''),email),'playing'
    from public.profiles where id=v_uid returning * into p;
  else
    if p.status='disqualified' then raise exception 'Akun ini didiskualifikasi dari kompetisi'; end if;
    if p.status='finished' then raise exception 'Kompetisi sudah diselesaikan oleh akun ini'; end if;
    update public.competition_participants set status='playing' where id=p.id returning * into p;
  end if;

  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_uid,e.id,'participant_joined',jsonb_build_object('competition_id',c.id,'participant_id',p.id));

  return jsonb_build_object(
    'event_id',e.id,'competition_id',c.id,'participant_id',p.id,
    'resumed',p.joined_at<now()-interval '3 seconds',
    'event_status',e.status,'competition_status',c.status
  );
end;
$$;
revoke all on function public.join_v2_competition(text) from public,anon;
grant execute on function public.join_v2_competition(text) to authenticated;

-- Safe leaderboard endpoint. Students may inspect other display names/scores
-- only for a competition they joined; teachers/admins may inspect their own.
create or replace function public.get_v2_leaderboard(p_competition_id uuid)
returns table(
  participant_id uuid,
  display_name text,
  score integer,
  correct_count integer,
  wrong_count integer,
  progress numeric,
  status text,
  final_rank integer
)
language plpgsql
stable
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_role text;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  select exists(
    select 1 from public.competition_participants cp
    where cp.competition_id=p_competition_id and cp.student_id=v_uid
  ) or exists(
    select 1 from public.competitions c
    join public.events e on e.id=c.event_id
    where c.id=p_competition_id and e.teacher_id=v_uid
  ) or v_role='super_admin'
  into v_allowed;
  if not v_allowed then raise exception 'Tidak memiliki akses ke leaderboard ini'; end if;

  return query
  select cp.id,cp.display_name,cp.score,cp.correct_count,cp.wrong_count,
         cp.progress,cp.status,s.final_rank
  from public.competition_participants cp
  left join public.scores s on s.participant_id=cp.id
  where cp.competition_id=p_competition_id and cp.status<>'disqualified'
  order by coalesce(s.final_rank,2147483647),cp.score desc,cp.correct_count desc,
           cp.finished_at asc nulls last,cp.joined_at asc;
end;
$$;
revoke all on function public.get_v2_leaderboard(uuid) from public,anon;
grant execute on function public.get_v2_leaderboard(uuid) to authenticated;

-- Explicit Data API grants for the V2 tables. RLS remains the row-level
-- authorization boundary. Do not grant table-wide UPDATE on profiles because
-- role, school_id and email are administrator-managed.
grant select,insert,delete on public.profiles to authenticated;
grant update(username,full_name,class_name,school_name,avatar_url,nis) on public.profiles to authenticated;

grant select,insert,update,delete on
  public.schools,
  public.classes,
  public.class_members,
  public.questions,
  public.question_options,
  public.events,
  public.event_questions,
  public.competitions,
  public.competition_participants,
  public.answers,
  public.scores,
  public.race_sessions,
  public.activity_logs,
  public.anti_cheat_logs,
  public.certificates,
  public.certificate_templates,
  public.notifications,
  public.app_settings
to authenticated;

-- Realtime publication is required for postgres_changes subscriptions.
do $$
declare
  t text;
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    foreach t in array array['events','competitions','competition_participants','notifications'] loop
      if not exists(
        select 1 from pg_publication_tables
        where pubname='supabase_realtime' and schemaname='public' and tablename=t
      ) then
        execute format('alter publication supabase_realtime add table public.%I',t);
      end if;
    end loop;
  end if;
end;
$$;
