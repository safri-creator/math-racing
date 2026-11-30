-- MATH RACING V2 FIRST SUPER ADMIN BOOTSTRAP
-- Run ONLY in the Supabase SQL Editor after the trusted owner has registered
-- and verified their email. Replace the email placeholder below.
-- This is an explicit one-time administrative operation. Never expose a
-- privileged role selector or this SQL through public registration.

begin;

do $$
declare
  v_admin_email text := 'REPLACE-WITH-OWNER-EMAIL';
  v_admin_id uuid;
begin
  if v_admin_email = 'REPLACE-WITH-OWNER-EMAIL'
     or position('@' in v_admin_email)=0 then
    raise exception 'Replace v_admin_email with the trusted owner email';
  end if;

  if exists(select 1 from public.profiles where role='super_admin') then
    raise exception 'A Super Admin already exists. Do not run the first-owner bootstrap again.';
  end if;

  select id into v_admin_id
  from auth.users
  where lower(email)=lower(trim(v_admin_email))
    and deleted_at is null
    and email_confirmed_at is not null;

  if v_admin_id is null then
    raise exception 'Verified Auth user not found. Register and verify the owner email first.';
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
