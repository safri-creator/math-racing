-- MATH RACING STAGING DEMO DATA
-- Run only after all V2 migrations, first Super Admin bootstrap,
-- and deployment of manage-students with MATH_RACING_DEMO_MODE=true.
-- Replace the teacher UUID below with a trusted teacher's Auth user UUID.
-- The script creates one demo school/class/event, assigns the ten demo accounts,
-- and inserts 20 questions (10 Turbo, 6 Atraksi, 4 Kecepatan/HOTS).
-- Event code: MRDEMO. Do not run on production.

begin;

do $$
declare
  v_teacher uuid := 'REPLACE_WITH_TEACHER_AUTH_USER_UUID'::uuid;
  v_school uuid;
  v_class uuid;
  v_event uuid;
  v_competition uuid;
  item jsonb;
  qid uuid;
  pos integer:=0;
  students uuid[];
  student_id uuid;
  questions jsonb := '[
    {"prompt":"Hasil dari 25 × 4 + 10 adalah ....","choices":["100","110","120","130"],"correct_index":1,"difficulty":"turbo","category":"Aritmetika"},
    {"prompt":"Hasil dari 12 × 5 − 15 adalah ....","choices":["40","45","50","55"],"correct_index":1,"difficulty":"turbo","category":"Aritmetika"},
    {"prompt":"Hasil dari 144 ÷ 12 + 8 adalah ....","choices":["18","20","22","24"],"correct_index":1,"difficulty":"turbo","category":"Bilangan"},
    {"prompt":"Nilai 25% × 200 adalah ....","choices":["25","40","50","60"],"correct_index":2,"difficulty":"turbo","category":"Persentase"},
    {"prompt":"Jika x + 15 = 32, nilai x adalah ....","choices":["15","16","17","18"],"correct_index":2,"difficulty":"turbo","category":"Aljabar"},
    {"prompt":"Nilai dari 3² + 4² adalah ....","choices":["7","12","25","49"],"correct_index":2,"difficulty":"turbo","category":"Bilangan"},
    {"prompt":"Hasil dari 2/3 + 1/6 adalah ....","choices":["1/2","2/3","5/6","1"],"correct_index":2,"difficulty":"turbo","category":"Pecahan"},
    {"prompt":"Nilai 0,75 × 80 adalah ....","choices":["40","50","60","70"],"correct_index":2,"difficulty":"turbo","category":"Aritmetika"},
    {"prompt":"Hasil dari 7 × 8 adalah ....","choices":["48","54","56","64"],"correct_index":2,"difficulty":"turbo","category":"Bilangan"},
    {"prompt":"Jika 2x = 18, nilai x adalah ....","choices":["6","8","9","10"],"correct_index":2,"difficulty":"turbo","category":"Aljabar"},
    {"prompt":"Segitiga siku-siku memiliki sisi siku-siku 6 cm dan 8 cm. Sisi miringnya adalah ....","choices":["8 cm","10 cm","12 cm","14 cm"],"correct_index":1,"difficulty":"atraksi","category":"Geometri"},
    {"prompt":"Luas segitiga dengan alas 12 cm dan tinggi 8 cm adalah ....","choices":["36 cm²","42 cm²","48 cm²","60 cm²"],"correct_index":2,"difficulty":"atraksi","category":"Geometri"},
    {"prompt":"Median dari data 3, 5, 7, 9, 11 adalah ....","choices":["5","6","7","8"],"correct_index":2,"difficulty":"atraksi","category":"Statistika"},
    {"prompt":"Peluang muncul sisi gambar pada satu kali pelemparan koin seimbang adalah ....","choices":["1/4","1/3","1/2","2/3"],"correct_index":2,"difficulty":"atraksi","category":"Peluang"},
    {"prompt":"Jika 3x − 7 = 14, nilai x adalah ....","choices":["5","6","7","8"],"correct_index":2,"difficulty":"atraksi","category":"Aljabar"},
    {"prompt":"Nilai sin 30° adalah ....","choices":["0","1/2","√3/2","1"],"correct_index":1,"difficulty":"atraksi","category":"Trigonometri"},
    {"prompt":"Harga barang Rp150.000 didiskon 20%. Harga setelah diskon adalah ....","choices":["Rp110.000","Rp115.000","Rp120.000","Rp125.000"],"correct_index":2,"difficulty":"kecepatan","category":"HOTS"},
    {"prompt":"Pola bilangan 2, 6, 12, 20, 30, ... memiliki suku berikutnya ....","choices":["36","40","42","48"],"correct_index":2,"difficulty":"kecepatan","category":"Logika Matematika"},
    {"prompt":"Rata-rata lima nilai adalah 80. Jika empat nilai berjumlah 312, nilai kelima adalah ....","choices":["78","80","82","88"],"correct_index":1,"difficulty":"kecepatan","category":"HOTS"},
    {"prompt":"Dua dadu seimbang dilempar bersamaan. Peluang jumlah mata dadu 7 adalah ....","choices":["1/12","1/6","1/4","1/3"],"correct_index":1,"difficulty":"kecepatan","category":"Peluang"}
  ]'::jsonb;
begin
  if v_teacher='00000000-0000-0000-0000-000000000000'::uuid then
    raise exception 'Ganti UUID guru demo terlebih dahulu';
  end if;
  if not exists(select 1 from public.profiles where id=v_teacher and role in ('teacher','super_admin')) then
    raise exception 'UUID harus milik akun guru atau Super Admin yang valid';
  end if;

  insert into public.schools(name,code,address,created_by)
  values('Sekolah Demo MATH RACING','MR-DEMO','Sekolah uji coba staging',v_teacher)
  on conflict(code) do update set name=excluded.name,address=excluded.address,created_by=excluded.created_by
  returning id into v_school;

  select id into v_class from public.classes
  where school_id=v_school and name='XI MIPA DEMO' and homeroom_teacher_id=v_teacher
  limit 1;
  if v_class is null then
    insert into public.classes(school_id,name,grade_level,homeroom_teacher_id)
    values(v_school,'XI MIPA DEMO','XI',v_teacher) returning id into v_class;
  end if;

  select array_agg(id) into students from public.profiles
  where email in (
    'mathracing.test01@example.com','mathracing.test02@example.com',
    'mathracing.test03@example.com','mathracing.test04@example.com',
    'mathracing.test05@example.com','mathracing.test06@example.com',
    'mathracing.test07@example.com','mathracing.test08@example.com',
    'mathracing.test09@example.com','mathracing.test10@example.com'
  );
  if coalesce(array_length(students,1),0)<>10 then
    raise exception 'Pastikan sepuluh akun uji coba dibuat terlebih dahulu dari halaman Peserta';
  end if;

  update public.profiles set school_id=v_school,school_name='Sekolah Demo MATH RACING',
    class_name='XI MIPA DEMO',created_by=v_teacher
  where id=any(students);

  foreach student_id in array students loop
    insert into public.class_members(class_id,student_id)
    values(v_class,student_id) on conflict(class_id,student_id) do nothing;
  end loop;

  insert into public.events(teacher_id,title,description,organizer,class_id,class_name,code,status,duration_minutes,config)
  values(v_teacher,'MATH RACING — DEMO CHAMPIONSHIP','Event uji coba 20 soal untuk sepuluh akun demo.','Bimbel As-Sakinah',
    v_class,'XI MIPA DEMO','MRDEMO','waiting',20,
    jsonb_build_object('game_mode','strategy','turbo_quota',10,'atraksi_quota',6,'kecepatan_quota',4,
      'turbo_time_limit_seconds',30,'atraksi_time_limit_seconds',45,'kecepatan_time_limit_seconds',60,
      'strict_mode',true,'require_fullscreen',false))
  returning id into v_event;

  insert into public.competitions(event_id,title,status)
  values(v_event,'MATH RACING — DEMO CHAMPIONSHIP','waiting')
  returning id into v_competition;

  for item in select value from jsonb_array_elements(questions) loop
    insert into public.questions(owner_id,category,difficulty,prompt,choices,correct_index,points)
    values(v_teacher,item->>'category',item->>'difficulty',item->>'prompt',item->'choices',
      (item->>'correct_index')::smallint,
      case item->>'difficulty' when 'turbo' then 10 when 'atraksi' then 20 else 30 end)
    returning id into qid;
    pos:=pos+1;
    insert into public.event_questions(event_id,question_id,position,points)
    values(v_event,qid,pos,case item->>'difficulty' when 'turbo' then 10 when 'atraksi' then 20 else 30 end);
  end loop;

  update public.events set question_count=pos where id=v_event;
  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_teacher,v_event,'demo_seeded',jsonb_build_object('competition_id',v_competition,'students',10,'questions',pos));
end;
$$;

commit;

-- After running this script:
-- 1. Open /teacher/live?event=<the event UUID shown in the inserted events row>.
-- 2. Students log in with their demo email or username and temporary password.
-- 3. Students join using event code MRDEMO.
-- 4. Add more than one device/browser for concurrency testing only with separate accounts.
