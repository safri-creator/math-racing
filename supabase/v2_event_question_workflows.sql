-- Correct event class binding and implement the bulk import RPC.
drop function if exists public.create_v2_event(text,text,text,text,integer,jsonb);
create or replace function public.create_v2_event(
  p_title text,
  p_code text,
  p_description text default null,
  p_class_name text default null,
  p_duration_minutes integer default 15,
  p_config jsonb default '{}'::jsonb,
  p_class_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  e public.events;
  c public.competitions;
  v_title text := trim(coalesce(p_title,''));
  v_class_name text;
  v_code text := upper(trim(coalesce(p_code,'')));
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role is null or v_role not in ('teacher','super_admin') then raise exception 'Hanya guru yang dapat membuat event'; end if;
  if v_title='' then raise exception 'Nama event wajib diisi'; end if;
  if v_code !~ '^[A-Z0-9]{4,12}$' then raise exception 'Kode event harus 4–12 karakter huruf/angka'; end if;
  if coalesce(p_duration_minutes,0) not between 1 and 240 then raise exception 'Durasi harus 1–240 menit'; end if;
  if coalesce((p_config->>'turbo_quota')::integer,0)<0 or coalesce((p_config->>'atraksi_quota')::integer,0)<0 or coalesce((p_config->>'kecepatan_quota')::integer,0)<0
     or coalesce((p_config->>'turbo_quota')::integer,0)>100 or coalesce((p_config->>'atraksi_quota')::integer,0)>100 or coalesce((p_config->>'kecepatan_quota')::integer,0)>100 then
    raise exception 'Kuota setiap tingkat harus 0–100';
  end if;
  if coalesce((p_config->>'turbo_quota')::integer,0)+coalesce((p_config->>'atraksi_quota')::integer,0)+coalesce((p_config->>'kecepatan_quota')::integer,0)=0 then
    raise exception 'Minimal satu kuota tingkat soal harus lebih dari nol';
  end if;
  if coalesce((p_config->>'turbo_time_limit_seconds')::integer,30) not between 10 and 300
     or coalesce((p_config->>'atraksi_time_limit_seconds')::integer,45) not between 10 and 300
     or coalesce((p_config->>'kecepatan_time_limit_seconds')::integer,60) not between 10 and 300 then
    raise exception 'Batas waktu soal harus 10–300 detik';
  end if;

  if p_class_id is not null then
    select name into v_class_name from public.classes
    where id=p_class_id and (homeroom_teacher_id=v_uid or v_role='super_admin');
    if not found then raise exception 'Kelas tidak ditemukan atau bukan kewenangan guru'; end if;
  else
    v_class_name:=nullif(trim(coalesce(p_class_name,'')), '');
  end if;

  insert into public.events(
    teacher_id,title,description,class_id,class_name,code,status,duration_minutes,config
  ) values (
    v_uid,v_title,nullif(trim(coalesce(p_description,'')), ''),
    p_class_id,v_class_name,v_code,'waiting',
    p_duration_minutes,coalesce(p_config,'{}'::jsonb)
  ) returning * into e;

  insert into public.competitions(event_id,title,status)
  values(e.id,e.title,'waiting') returning * into c;

  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_uid,e.id,'event_created',jsonb_build_object('competition_id',c.id,'event_code',e.code));

  return jsonb_build_object('event',to_jsonb(e),'competition',to_jsonb(c));
end;
$$;
drop function if exists public.create_v2_event(text,text,text,text,integer,jsonb);
revoke all on function public.create_v2_event(text,text,text,text,integer,jsonb,uuid) from public,anon;
grant execute on function public.create_v2_event(text,text,text,text,integer,jsonb,uuid) to authenticated;



-- Secure server-side bulk question import used by the teacher UI.
create or replace function public.import_v2_questions(p_event_id uuid,p_questions jsonb)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  e public.events;
  item jsonb;
  v_choices jsonb;
  v_prompt text;
  v_difficulty text;
  v_category text;
  v_correct integer;
  v_points integer;
  v_count integer:=0;
  v_position integer;
  v_school uuid;
  qid uuid;
begin
  if v_uid is null or not exists(select 1 from public.profiles where id=v_uid and role in ('teacher','super_admin')) then
    raise exception 'Hanya guru yang dapat mengimpor soal';
  end if;
  select * into e from public.events where id=p_event_id and (teacher_id=v_uid or public.current_app_role()='super_admin') for update;
  if not found then raise exception 'Event tidak ditemukan atau tidak memiliki akses'; end if;
  if jsonb_typeof(p_questions)<>'array' or jsonb_array_length(p_questions)=0 or jsonb_array_length(p_questions)>500 then
    raise exception 'File harus berisi 1–500 soal';
  end if;
  select school_id into v_school from public.profiles where id=v_uid;
  select coalesce(max(position),0) into v_position from public.event_questions where event_id=e.id;
  for item in select value from jsonb_array_elements(p_questions) loop
    v_prompt:=trim(coalesce(item->>'prompt',''));
    v_choices:=item->'choices';
    v_difficulty:=coalesce(item->>'difficulty','turbo');
    v_category:=coalesce(nullif(trim(item->>'category'),''),'Aritmetika');
    v_correct:=case when coalesce(item->>'correct_index','') ~ '^[0-3]$' then (item->>'correct_index')::integer else -1 end;
    v_points:=case when coalesce(item->>'points','') ~ '^\d+$' then (item->>'points')::integer else
      case v_difficulty when 'turbo' then 10 when 'atraksi' then 20 else 30 end end;
    if v_prompt='' or jsonb_typeof(v_choices)<>'array' or jsonb_array_length(v_choices)<>4
      or exists(select 1 from jsonb_array_elements_text(v_choices) x where trim(x)='')
      or v_correct not between 0 and 3 or v_difficulty not in ('turbo','atraksi','kecepatan')
      or v_points<0 or v_points>1000 then
      raise exception 'Format soal tidak valid pada baris %',v_count+2;
    end if;
    insert into public.questions(owner_id,school_id,category,difficulty,prompt,prompt_image,choices,correct_index,explanation,points)
    values(v_uid,v_school,v_category,v_difficulty,v_prompt,nullif(item->>'prompt_image',''),
      v_choices,v_correct,nullif(item->>'explanation',''),v_points)
    returning id into qid;
    v_position:=v_position+1;
    insert into public.event_questions(event_id,question_id,position,points)
    values(e.id,qid,v_position,v_points);
    v_count:=v_count+1;
  end loop;
  update public.events set question_count=(select count(*) from public.event_questions where event_id=e.id),updated_at=now()
  where id=e.id;
  return jsonb_build_object('imported',v_count);
end;
$$;
revoke all on function public.import_v2_questions(uuid,jsonb) from public,anon;
grant execute on function public.import_v2_questions(uuid,jsonb) to authenticated;
