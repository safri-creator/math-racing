-- MATH RACING V2 OPERATIONAL FIXES
-- Apply after v2_platform_hardening.sql. Additive and safe for V2 objects.

-- Profile owner may edit the school label stored at registration.
revoke update on public.profiles from authenticated;
grant update(username,full_name,class_name,school_name,avatar_url) on public.profiles to authenticated;

-- Teachers can maintain membership only for their own classes.
drop policy if exists "class members teacher insert" on public.class_members;
create policy "class members teacher insert" on public.class_members
for insert to authenticated
with check (
  exists(select 1 from public.classes c where c.id=class_id and c.homeroom_teacher_id=auth.uid())
  or public.current_app_role()='super_admin'
);
drop policy if exists "class members teacher delete" on public.class_members;
create policy "class members teacher delete" on public.class_members
for delete to authenticated
using (
  exists(select 1 from public.classes c where c.id=class_id and c.homeroom_teacher_id=auth.uid())
  or public.current_app_role()='super_admin'
);

-- Freeze the race and active question clocks while the teacher pauses.
alter table public.competitions
  add column if not exists paused_at timestamptz;

create unique index if not exists certificates_one_per_participant_idx
  on public.certificates(participant_id);

create or replace function public.control_v2_competition(p_competition_id uuid,p_action text)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  c public.competitions;
  e public.events;
  v_uid uuid:=auth.uid();
  v_pause_seconds integer;
begin
  select * into c from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
  select * into e from public.events where id=c.event_id;
  if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then
    raise exception 'Tidak memiliki akses';
  end if;

  if p_action='pause' and c.status='active' then
    update public.competitions set status='paused',paused_at=clock_timestamp()
    where id=c.id returning * into c;
  elsif p_action='resume' and c.status='paused' then
    v_pause_seconds:=greatest(0,ceil(extract(epoch from (clock_timestamp()-coalesce(c.paused_at,clock_timestamp()))))::integer);
    update public.competitions
      set status='active',
          started_at=started_at+make_interval(secs=>v_pause_seconds),
          paused_at=null
    where id=c.id returning * into c;
    update public.competition_participants
      set question_started_at=question_started_at+make_interval(secs=>v_pause_seconds),
          question_deadline_at=question_deadline_at+make_interval(secs=>v_pause_seconds)
    where competition_id=c.id and question_deadline_at is not null;
  elsif p_action='finish' and c.status in ('active','paused','waiting') then
    update public.competitions set status='finished',finished_at=now(),paused_at=null
    where id=c.id returning * into c;
    update public.competition_participants
      set status=case when status='disqualified' then status else 'finished' end,
          finished_at=coalesce(finished_at,now())
    where competition_id=c.id and status in ('playing','waiting','disconnected');
    update public.events set status='finished',ends_at=now() where id=e.id;
  else
    raise exception 'Perubahan status tidak diizinkan';
  end if;
  return jsonb_build_object('competition_id',c.id,'status',c.status,'started_at',c.started_at,'paused_at',c.paused_at);
end;
$$;
revoke all on function public.control_v2_competition(uuid,text) from public,anon;
grant execute on function public.control_v2_competition(uuid,text) to authenticated;

-- Expired question timer is committed as a timed-out answer and the next
-- question is issued on the next request. Re-fetching never resets a timer.
create or replace function public.get_v2_question(
  p_participant_id uuid,
  p_difficulty text default null
) returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  e public.events;
  q public.questions;
  v_total integer;
  v_answered integer;
  v_seconds integer;
  v_now timestamptz:=clock_timestamp();
  v_inserted integer:=0;
  v_quota integer;
  v_used integer;
begin
  if p_difficulty is not null and p_difficulty not in ('turbo','atraksi','kecepatan') then
    raise exception 'Kategori soal tidak valid';
  end if;
  select * into p from public.competition_participants
    where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  select * into c from public.competitions where id=p.competition_id;
  select * into e from public.events where id=c.event_id;
  if c.status<>'active' or p.status<>'playing' then raise exception 'Kompetisi belum aktif'; end if;

  if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes) then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now) where id=p.id;
    return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
  end if;

  -- Persist expiry once; the unique answer constraint prevents double penalties.
  if p.current_question_id is not null and p.question_deadline_at is not null
     and v_now>p.question_deadline_at
     and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
    insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
    values(c.id,p.id,p.current_question_id,null,false,
      greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true)
    on conflict(participant_id,question_id) do nothing;
    get diagnostics v_inserted = row_count;
    update public.competition_participants set
      wrong_count=wrong_count+v_inserted,
      answered_question_count=answered_question_count+v_inserted,
      current_question_id=null,question_started_at=null,question_deadline_at=null
    where id=p.id returning * into p;
    select count(*) into v_total from public.event_questions where event_id=e.id;
    select count(*) into v_answered from public.answers where participant_id=p.id;
    update public.competition_participants set
      progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end
    where id=p.id returning * into p;
  end if;

  if p.current_question_id is not null
     and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
    select * into q from public.questions where id=p.current_question_id;
    return jsonb_build_object(
      'finished',false,'available',true,
      'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
      'time_left_seconds',greatest(0,ceil(extract(epoch from (p.question_deadline_at-v_now)))::integer),
      'question_number',p.answered_question_count+1,
      'total_questions',(select count(*) from public.event_questions where event_id=e.id)
    );
  end if;

  select count(*) into v_total from public.event_questions where event_id=e.id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  if v_answered>=v_total then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),progress=100 where id=p.id;
    return jsonb_build_object('finished',true);
  end if;

  if p_difficulty is not null then
    v_quota:=coalesce(
      nullif((e.config->>(p_difficulty||'_quota'))::integer,0),
      (select count(*) from public.event_questions eq join public.questions qx on qx.id=eq.question_id where eq.event_id=e.id and qx.difficulty=p_difficulty)
    );
    select count(*) into v_used
    from public.answers a join public.questions qx on qx.id=a.question_id
    where a.participant_id=p.id and qx.difficulty=p_difficulty;
    if v_used>=v_quota then
      return jsonb_build_object('finished',false,'available',false,'remaining',greatest(0,v_total-v_answered),'message','Kuota soal tingkat ini sudah habis. Pilih tingkat lain.');
    end if;
  end if;

  select question_row.* into q
  from public.event_questions eq
  join public.questions question_row on question_row.id=eq.question_id
  where eq.event_id=e.id
    and (p_difficulty is null or question_row.difficulty=p_difficulty)
    and not exists(select 1 from public.answers a where a.participant_id=p.id and a.question_id=question_row.id)
  order by random() limit 1;

  if not found then
    return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,'message','Tidak ada soal tersisa pada tingkat ini. Pilih tingkat lain.');
  end if;

  v_seconds:=greatest(10,coalesce(
    nullif((e.config->>'question_time_limit_seconds')::integer,0),
    case q.difficulty when 'turbo' then 30 when 'atraksi' then 45 else 60 end
  ));
  update public.competition_participants set
    current_question_id=q.id,question_started_at=v_now,
    question_deadline_at=v_now+make_interval(secs=>v_seconds)
  where id=p.id;

  return jsonb_build_object(
    'finished',false,'available',true,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
    'time_left_seconds',v_seconds,'question_number',v_answered+1,'total_questions',v_total
  );
end;
$$;
revoke all on function public.get_v2_question(uuid,text) from public,anon;
grant execute on function public.get_v2_question(uuid,text) to authenticated;

-- Issue certificates only after the teacher has locked final results.
create or replace function public.issue_v2_certificates(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  c public.competitions;
  e public.events;
  v_uid uuid:=auth.uid();
  r record;
  v_kind text;
  v_no text;
  v_qr text;
  v_count integer:=0;
begin
  select * into c from public.competitions where id=p_competition_id for update;
  if not found or c.result_locked_at is null then
    raise exception 'Hasil harus disahkan dan dikunci sebelum sertifikat diterbitkan';
  end if;
  select * into e from public.events where id=c.event_id;
  if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then
    raise exception 'Tidak memiliki akses';
  end if;
  for r in
    select cp.id as participant_id,coalesce(s.final_rank,0) as final_rank
    from public.competition_participants cp
    left join public.scores s on s.participant_id=cp.id
    where cp.competition_id=c.id and cp.status<>'disqualified'
    order by coalesce(s.final_rank,2147483647)
  loop
    v_kind:=case r.final_rank when 1 then 'champion_1' when 2 then 'champion_2' when 3 then 'champion_3' else 'participant' end;
    v_no:='MR-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
    v_qr:=encode(gen_random_bytes(24),'hex');
    insert into public.certificates(participant_id,certificate_no,kind,qr_payload,issued_by)
    values(r.participant_id,v_no,v_kind,v_qr,v_uid)
    on conflict(participant_id) do nothing;
    if found then v_count:=v_count+1; end if;
  end loop;
  return jsonb_build_object('issued',v_count,'competition_id',c.id);
end;
$$;
revoke all on function public.issue_v2_certificates(uuid) from public,anon;
grant execute on function public.issue_v2_certificates(uuid) to authenticated;

-- Public verification reveals only certificate validity and achievement fields.
create or replace function public.verify_v2_certificate(p_qr_payload text)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,auth,pg_temp
as $$
declare r record;
begin
  select cert.certificate_no,cert.kind,cert.issued_at,cp.display_name,
         e.title as event_title,s.final_rank
  into r
  from public.certificates cert
  join public.competition_participants cp on cp.id=cert.participant_id
  join public.competitions c on c.id=cp.competition_id
  join public.events e on e.id=c.event_id
  left join public.scores s on s.participant_id=cp.id
  where cert.qr_payload=p_qr_payload and c.result_locked_at is not null;
  if not found then return jsonb_build_object('valid',false); end if;
  return jsonb_build_object('valid',true,'certificate_no',r.certificate_no,
    'kind',r.kind,'issued_at',r.issued_at,'student_name',r.display_name,
    'event_title',r.event_title,'rank',r.final_rank);
end;
$$;
revoke all on function public.verify_v2_certificate(text) from public,anon;
grant execute on function public.verify_v2_certificate(text) to anon,authenticated;


-- Transactional bulk question import from Excel/CSV parsing in the browser.
create or replace function public.import_v2_questions(p_event_id uuid,p_questions jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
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
  v_position integer;
  v_question_id uuid;
  v_count integer:=0;
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select * into e from public.events where id=p_event_id for update;
  if not found then raise exception 'Event tidak ditemukan'; end if;
  if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then
    raise exception 'Tidak memiliki akses ke event ini';
  end if;
  if jsonb_typeof(p_questions)<>'array' or jsonb_array_length(p_questions)<1 or jsonb_array_length(p_questions)>500 then
    raise exception 'Impor harus berisi 1 sampai 500 soal';
  end if;
  select coalesce(max(position),0) into v_position from public.event_questions where event_id=e.id;
  for item in select value from jsonb_array_elements(p_questions) loop
    v_prompt:=trim(coalesce(item->>'prompt',''));
    v_category:=coalesce(nullif(trim(item->>'category'),''),'Aritmetika');
    v_difficulty:=coalesce(nullif(trim(item->>'difficulty'),''),'turbo');
    v_choices:=item->'choices';
    v_correct:=coalesce((item->>'correct_index')::integer,-1);
    v_points:=coalesce((item->>'points')::integer,case v_difficulty when 'turbo' then 10 when 'atraksi' then 20 else 30 end);
    if v_prompt='' then raise exception 'Pertanyaan tidak boleh kosong'; end if;
    if v_difficulty not in ('turbo','atraksi','kecepatan') then raise exception 'Tingkat soal tidak valid: %',v_difficulty; end if;
    if jsonb_typeof(v_choices)<>'array' or jsonb_array_length(v_choices)<>4 then raise exception 'Setiap soal harus memiliki tepat empat pilihan'; end if;
    if v_correct not between 0 and 3 then raise exception 'correct_index harus 0 sampai 3'; end if;
    insert into public.questions(owner_id,category,difficulty,prompt,choices,correct_index,explanation,points)
    values(v_uid,v_category,v_difficulty,v_prompt,v_choices,v_correct,nullif(trim(item->>'explanation'),''),greatest(0,v_points))
    returning id into v_question_id;
    v_position:=v_position+1;
    insert into public.event_questions(event_id,question_id,position,points)
    values(e.id,v_question_id,v_position,greatest(0,v_points));
    v_count:=v_count+1;
  end loop;
  update public.events set question_count=(select count(*) from public.event_questions where event_id=e.id) where id=e.id;
  return jsonb_build_object('imported',v_count,'event_id',e.id);
end;
$$;
revoke all on function public.import_v2_questions(uuid,jsonb) from public,anon;
grant execute on function public.import_v2_questions(uuid,jsonb) to authenticated;
