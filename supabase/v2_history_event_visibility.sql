-- Allow students to see event summaries for competitions they participated in,
-- even after an event is finished, so history and certificates retain their labels.
drop policy if exists "events visible by role and status" on public.events;
create policy "events visible by role and status" on public.events
for select to authenticated
using(
  status in ('waiting','scheduled','active')
  or teacher_id=(select auth.uid())
  or (select public.current_app_role())='super_admin'
  or exists(
    select 1 from public.competitions c
    join public.competition_participants cp on cp.competition_id=c.id
    where c.event_id=events.id and cp.student_id=(select auth.uid())
  )
);
