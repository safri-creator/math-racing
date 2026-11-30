-- Teacher class roster management, constrained to owned classes and students.
drop policy if exists "class members teacher insert" on public.class_members;
create policy "class members teacher insert" on public.class_members
for insert to authenticated
with check(exists(
  select 1 from public.classes c
  join public.profiles p on p.id=student_id
  where c.id=class_id
    and (c.homeroom_teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin')
    and p.role='student'
    and (c.school_id is null or p.school_id is null or c.school_id=p.school_id)
));
drop policy if exists "class members teacher update" on public.class_members;
create policy "class members teacher update" on public.class_members
for update to authenticated
using(exists(select 1 from public.classes c where c.id=class_id and (c.homeroom_teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin')))
with check(exists(
  select 1 from public.classes c join public.profiles p on p.id=student_id
  where c.id=class_id and (c.homeroom_teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin')
    and p.role='student' and (c.school_id is null or p.school_id is null or c.school_id=p.school_id)
));
drop policy if exists "class members teacher delete" on public.class_members;
create policy "class members teacher delete" on public.class_members
for delete to authenticated
using(exists(select 1 from public.classes c where c.id=class_id and (c.homeroom_teacher_id=(select auth.uid()) or (select public.current_app_role())='super_admin')));
