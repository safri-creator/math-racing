-- Fix recursive RLS evaluation on public.profiles.
-- The previous policy read profiles.school_id/school_name from subqueries
-- inside the profiles SELECT policy, which caused PostgreSQL 42P17.
-- These SECURITY DEFINER helpers run as postgres and only return the
-- currently authenticated user's own school attributes.

create or replace function private.current_user_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.school_id
  from public.profiles p
  where p.id = (select auth.uid());
$$;

create or replace function private.current_user_school_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.school_name
  from public.profiles p
  where p.id = (select auth.uid());
$$;

revoke all on function private.current_user_school_id() from public, anon;
revoke all on function private.current_user_school_name() from public, anon;
grant execute on function private.current_user_school_id() to authenticated;
grant execute on function private.current_user_school_name() to authenticated;

drop policy if exists "profile scoped read" on public.profiles;

create policy "profile scoped read"
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or (select private.current_app_role()) = 'super_admin'
  or (
    (select private.current_app_role()) = 'teacher'
    and (
      created_by = (select auth.uid())
      or (
        school_id is not null
        and school_id = (select private.current_user_school_id())
      )
      or (
        school_name is not null
        and school_name = (select private.current_user_school_name())
      )
      or exists (
        select 1
        from public.class_members cm
        join public.classes cl on cl.id = cm.class_id
        where cm.student_id = profiles.id
          and cl.homeroom_teacher_id = (select auth.uid())
      )
    )
  )
);
