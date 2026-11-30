-- Close remaining RLS policy gaps found by Supabase Security Advisor.
drop policy if exists "app settings super admin" on public.app_settings;
create policy "app settings super admin" on public.app_settings
for all to authenticated
using(public.current_app_role()='super_admin')
with check(public.current_app_role()='super_admin');

drop policy if exists "question options via question" on public.question_options;
create policy "question options via question" on public.question_options
for select to authenticated
using(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or q.is_public or public.current_app_role()='super_admin')));

drop policy if exists "question options owner manage" on public.question_options;
create policy "question options owner manage" on public.question_options
for all to authenticated
using(exists(select 1 from public.questions q where q.id=question_id and (q.owner_id=auth.uid() or public.current_app_role()='super_admin')))
with check(exists(select 1 from public.questions q where q.id=question_id and (q.owner_id=auth.uid() or public.current_app_role()='super_admin')));

drop policy if exists "certificate templates owner" on public.certificate_templates;
create policy "certificate templates owner" on public.certificate_templates
for all to authenticated
using(owner_id=auth.uid() or public.current_app_role()='super_admin')
with check(owner_id=auth.uid() or public.current_app_role()='super_admin');

drop policy if exists "race sessions owner teacher" on public.race_sessions;
create policy "race sessions owner teacher" on public.race_sessions
for select to authenticated
using(exists(select 1 from public.competition_participants cp where cp.id=participant_id and cp.student_id=auth.uid())
 or exists(select 1 from public.competition_participants cp join public.competitions c on c.id=cp.competition_id join public.events e on e.id=c.event_id where cp.id=participant_id and e.teacher_id=auth.uid())
 or public.current_app_role()='super_admin');
