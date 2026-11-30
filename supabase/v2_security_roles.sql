-- MATH RACING V2 ROLE ADMINISTRATION
-- Run after v2_core_schema.sql. Never promote users based only on signup metadata.
create or replace function public.assign_app_role(
  p_user_id uuid,
  p_role text
) returns void
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='super_admin') then
    raise exception 'Hanya Super Admin yang dapat menetapkan role';
  end if;
  if p_role not in ('teacher','student','super_admin') then
    raise exception 'Role tidak valid';
  end if;
  update public.profiles set role=p_role,updated_at=now() where id=p_user_id;
  if not found then raise exception 'Profil pengguna tidak ditemukan'; end if;
end;
$$;
revoke all on function public.assign_app_role(uuid,text) from public,anon;
grant execute on function public.assign_app_role(uuid,text) to authenticated;

create or replace function public.register_teacher_profile(
  p_user_id uuid,
  p_full_name text,
  p_school_id uuid default null
) returns void
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='super_admin') then
    raise exception 'Hanya Super Admin yang dapat mendaftarkan guru';
  end if;
  update public.profiles set role='teacher',full_name=trim(p_full_name),school_id=p_school_id,updated_at=now() where id=p_user_id;
  if not found then raise exception 'Profil pengguna tidak ditemukan'; end if;
end;
$$;
revoke all on function public.register_teacher_profile(uuid,text,uuid) from public,anon;
grant execute on function public.register_teacher_profile(uuid,text,uuid) to authenticated;

-- Authenticated teachers can create and manage only their own schools and classes.
drop policy if exists "schools owner" on public.schools;
create policy "schools owner" on public.schools for all to authenticated
using(created_by=auth.uid() or public.current_app_role()='super_admin')
with check(created_by=auth.uid() or public.current_app_role()='super_admin');
drop policy if exists "classes teacher" on public.classes;
create policy "classes teacher" on public.classes for all to authenticated
using(homeroom_teacher_id=auth.uid() or public.current_app_role()='super_admin')
with check(homeroom_teacher_id=auth.uid() or public.current_app_role()='super_admin');
drop policy if exists "class members teacher and self" on public.class_members;
create policy "class members teacher and self" on public.class_members for select to authenticated
using(student_id=auth.uid() or exists(select 1 from public.classes c where c.id=class_id and c.homeroom_teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "questions owner and teacher" on public.questions;
create policy "questions owner and teacher" on public.questions for all to authenticated
using(owner_id=auth.uid() or is_public or public.current_app_role()='super_admin')
with check(owner_id=auth.uid() or public.current_app_role()='super_admin');
drop policy if exists "event questions owner" on public.event_questions;
create policy "event questions owner" on public.event_questions for all to authenticated
using(exists(select 1 from public.events e where e.id=event_id and (e.teacher_id=auth.uid() or public.current_app_role()='super_admin')))
with check(exists(select 1 from public.events e where e.id=event_id and (e.teacher_id=auth.uid() or public.current_app_role()='super_admin')));
drop policy if exists "competition participant own teacher" on public.competitions;
create policy "competition participant own teacher" on public.competitions for select to authenticated
using(exists(select 1 from public.events e where e.id=event_id and (e.teacher_id=auth.uid() or public.current_app_role()='super_admin')) or exists(select 1 from public.competition_participants cp where cp.competition_id=id and cp.student_id=auth.uid()));
drop policy if exists "scores own teacher" on public.scores;
create policy "scores own teacher" on public.scores for select to authenticated
using(exists(select 1 from public.competition_participants cp where cp.id=participant_id and cp.student_id=auth.uid()) or exists(select 1 from public.competitions c join public.events e on e.id=c.event_id where c.id=competition_id and e.teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "certificate owner teacher" on public.certificates;
create policy "certificate owner teacher" on public.certificates for select to authenticated
using(exists(select 1 from public.competition_participants cp where cp.id=participant_id and cp.student_id=auth.uid()) or exists(select 1 from public.competition_participants cp join public.competitions c on c.id=cp.competition_id join public.events e on e.id=c.event_id where cp.id=participant_id and e.teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "anti cheat teacher" on public.anti_cheat_logs;
create policy "anti cheat teacher" on public.anti_cheat_logs for select to authenticated
using(exists(select 1 from public.competition_participants cp join public.competitions c on c.id=cp.competition_id join public.events e on e.id=c.event_id where cp.id=participant_id and e.teacher_id=auth.uid()) or public.current_app_role()='super_admin');
drop policy if exists "activity owner teacher" on public.activity_logs;
create policy "activity owner teacher" on public.activity_logs for select to authenticated
using(actor_id=auth.uid() or public.current_app_role()='super_admin' or exists(select 1 from public.events e where e.id=event_id and e.teacher_id=auth.uid()));
