-- Remove recursive event visibility policy branch.
-- The old SELECT policy queried competitions/competition_participants;
-- their policies can read events again, causing PostgreSQL 42P17.
-- Waiting/scheduled/active events remain discoverable by signed-in students.
-- Owners and super admins can also read their events regardless of status.

drop policy if exists "events visible by role and status" on public.events;

create policy "events visible by role and status"
on public.events
for select
to authenticated
using (
  status = any (array['waiting'::text, 'scheduled'::text, 'active'::text])
  or teacher_id = (select auth.uid())
  or (select private.current_app_role()) = 'super_admin'
);
