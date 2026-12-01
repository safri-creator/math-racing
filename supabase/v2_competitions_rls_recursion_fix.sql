-- Fix infinite recursion between competitions and competition_participants RLS.
-- competitions SELECT used EXISTS(competition_participants), while the
-- participant SELECT policy joins competitions, creating an RLS cycle.
-- This narrowly scoped SECURITY DEFINER helper checks only membership.

create or replace function private.is_competition_participant(
  p_competition_id uuid,
  p_student_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.competition_participants cp
    where cp.competition_id = p_competition_id
      and cp.student_id = p_student_id
  );
$$;

revoke all on function private.is_competition_participant(uuid, uuid) from public, anon;
grant execute on function private.is_competition_participant(uuid, uuid) to authenticated;

drop policy if exists "competition participant own teacher" on public.competitions;

create policy "competition participant own teacher"
on public.competitions
for select
to authenticated
using (
  exists (
    select 1
    from public.events e
    where e.id = competitions.event_id
      and (
        e.teacher_id = (select auth.uid())
        or (select private.current_app_role()) = 'super_admin'
      )
  )
  or (select private.is_competition_participant(competitions.id, (select auth.uid())))
);
