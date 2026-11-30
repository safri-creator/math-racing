-- MATH RACING V2 FIRST SUPER ADMIN BOOTSTRAP
-- Run ONLY after v2_core_schema.sql has been applied.
-- Replace the UUID with the Auth user UUID of the trusted project owner.
-- Obtain it from Supabase Dashboard > Authentication > Users.
-- This is an explicit one-time administrative operation; never expose this
-- script or a privileged role selector to public registration.

begin;

do $$
declare
  v_admin_id uuid := '00000000-0000-0000-0000-000000000000'::uuid;
begin
  if v_admin_id = '00000000-0000-0000-0000-000000000000'::uuid then
    raise exception 'Replace the bootstrap UUID with the trusted owner Auth user UUID';
  end if;

  if not exists (select 1 from auth.users where id=v_admin_id and deleted_at is null) then
    raise exception 'Auth user UUID not found or deleted';
  end if;

  update public.profiles
  set role='super_admin', updated_at=now()
  where id=v_admin_id;

  if not found then
    raise exception 'Profile not found. Confirm the V2 core schema trigger created the profile first.';
  end if;
end;
$$;

commit;

-- After the first Super Admin is bootstrapped:
-- 1. Sign in through the MATH RACING /login page.
-- 2. Use /admin/users to promote verified users to teacher.
-- 3. Do not run this bootstrap again for ordinary accounts.
