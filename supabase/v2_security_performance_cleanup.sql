-- MATH RACING V2 SECURITY / POLICY / QUERY PLAN CLEANUP

-- Keep the role lookup helper out of the exposed public API schema.
create schema if not exists private;
create or replace function private.current_app_role()
returns text
language sql
stable
security definer
set search_path=''
as $$
  select p.role from public.profiles p where p.id=(select auth.uid());
$$;
revoke all on function private.current_app_role() from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.current_app_role() to authenticated;

-- Public wrapper remains SECURITY INVOKER for compatibility with existing
-- policies and server RPCs, but delegates to the private helper.
create or replace function public.current_app_role()
returns text
language sql
stable
security invoker
set search_path=public,private,auth,pg_temp
as $$ select private.current_app_role(); $$;
revoke all on function public.current_app_role() from public,anon;
grant execute on function public.current_app_role() to authenticated;

-- Fix the student competition membership predicate.
drop policy if exists "competition participant own teacher" on public.competitions;
create policy "competition participant own teacher" on public.competitions
for select to authenticated
using(
  exists(select 1 from public.events e where e.id=competitions.event_id
    and (e.teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin'))
  or exists(select 1 from public.competition_participants cp
    where cp.competition_id=competitions.id and cp.student_id=(select auth.uid()))
);

-- Consolidate event SELECT into one policy. Write operations remain teacher/admin only.
drop policy if exists "students discover open events" on public.events;
drop policy if exists "teacher events owner" on public.events;
create policy "events visible by role and status" on public.events
for select to authenticated
using(status in ('waiting','scheduled','active')
  or teacher_id=(select auth.uid())
  or (select public.current_app_role())='super_admin');
create policy "events insert by owner" on public.events
for insert to authenticated
with check(teacher_id=(select auth.uid()) and (select public.current_app_role()) in ('teacher','super_admin'));
create policy "events update by owner" on public.events
for update to authenticated
using(teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin')
with check(teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin');
create policy "events delete by owner" on public.events
for delete to authenticated
using(teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin');

-- Wrap auth.uid/current_app_role in SELECT initplans in all existing policies.
do $$
declare r record; v_qual text; v_check text;
begin
  for r in select schemaname,tablename,policyname,qual,with_check
    from pg_policies where schemaname='public'
  loop
    if r.qual is not null then
      v_qual:=replace(replace(r.qual,'auth.uid()','(select auth.uid())'),'current_app_role()','(select public.current_app_role())');
      execute format('alter policy %I on %I.%I using (%s)',r.policyname,r.schemaname,r.tablename,v_qual);
    end if;
    if r.with_check is not null then
      v_check:=replace(replace(r.with_check,'auth.uid()','(select auth.uid())'),'current_app_role()','(select public.current_app_role())');
      execute format('alter policy %I on %I.%I with check (%s)',r.policyname,r.schemaname,r.tablename,v_check);
    end if;
  end loop;
end;
$$;

-- Cover foreign keys used in joins, deletes and scoped RLS lookups.
create index if not exists activity_logs_actor_id_idx on public.activity_logs(actor_id);
create index if not exists activity_logs_event_id_idx on public.activity_logs(event_id);
create index if not exists answers_question_id_idx on public.answers(question_id);
create index if not exists anti_cheat_logs_competition_id_idx on public.anti_cheat_logs(competition_id);
create index if not exists anti_cheat_logs_participant_id_idx on public.anti_cheat_logs(participant_id);
create index if not exists anti_cheat_logs_reviewed_by_idx on public.anti_cheat_logs(reviewed_by);
create index if not exists app_settings_updated_by_idx on public.app_settings(updated_by);
create index if not exists certificate_templates_owner_id_idx on public.certificate_templates(owner_id);
create index if not exists certificates_issued_by_idx on public.certificates(issued_by);
create index if not exists certificates_participant_id_idx on public.certificates(participant_id);
create index if not exists class_members_student_id_idx on public.class_members(student_id);
create index if not exists classes_homeroom_teacher_id_idx on public.classes(homeroom_teacher_id);
create index if not exists classes_school_id_idx on public.classes(school_id);
create index if not exists competition_participants_current_question_id_idx on public.competition_participants(current_question_id);
create index if not exists competition_participants_student_id_idx on public.competition_participants(student_id);
create index if not exists competitions_event_id_idx on public.competitions(event_id);
create index if not exists event_questions_question_id_idx on public.event_questions(question_id);
create index if not exists events_class_id_idx on public.events(class_id);
create index if not exists notifications_user_id_idx on public.notifications(user_id);
create index if not exists questions_owner_id_idx on public.questions(owner_id);
create index if not exists questions_school_id_idx on public.questions(school_id);
create index if not exists schools_created_by_idx on public.schools(created_by);
create index if not exists scores_competition_id_idx on public.scores(competition_id);
