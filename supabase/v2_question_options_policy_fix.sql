drop policy if exists "question options owner manage" on public.question_options;
drop policy if exists "question options via question" on public.question_options;

create policy "question options read via question" on public.question_options
for select to authenticated
using(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or q.is_public or public.current_app_role()='super_admin')));

create policy "question options insert owner" on public.question_options
for insert to authenticated
with check(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or public.current_app_role()='super_admin')));

create policy "question options update owner" on public.question_options
for update to authenticated
using(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or public.current_app_role()='super_admin')))
with check(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or public.current_app_role()='super_admin')));

create policy "question options delete owner" on public.question_options
for delete to authenticated
using(exists(select 1 from public.questions q where q.id=question_id and
  (q.owner_id=auth.uid() or public.current_app_role()='super_admin')));
