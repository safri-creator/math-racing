-- MATH RACING V2 OPERATIONAL FIXES
-- Apply after v2_platform_hardening.sql. Additive and safe for V2 objects.

-- Private per-attempt shuffled option order and matching answer index.
create table if not exists public.race_question_states(
 participant_id uuid primary key references public.competition_participants(id) on delete cascade,
 question_id uuid not null references public.questions(id) on delete cascade,
 shuffled_choices jsonb not null check(jsonb_typeof(shuffled_choices)='array' and jsonb_array_length(shuffled_choices)=4),
 correct_shuffled_index smallint not null check(correct_shuffled_index between 0 and 3),
 created_at timestamptz not null default now()
);
alter table public.race_question_states enable row level security;
revoke all on public.race_question_states from public,anon,authenticated;

-- Profile owner may edit the school label stored at registration.
revoke update on public.profiles from authenticated;
grant update(username,nis,full_name,class_name,school_name,avatar_url) on public.profiles to authenticated;
create unique index if not exists profiles_student_nis_unique_idx on public.profiles(nis) where nis is not null and role='student';


drop policy if exists "profile scoped read" on public.profiles;
create or replace function public.current_app_school_id() returns uuid
language sql stable security definer set search_path=public,auth,pg_temp
as $ select school_id from public.profiles where id=auth.uid(); $;
create or replace function public.current_app_school_name() returns text
language sql stable security definer set search_path=public,auth,pg_temp
as $ select school_name from public.profiles where id=auth.uid(); $;
revoke all on function public.current_app_school_id() from public,anon;
revoke all on function public.current_app_school_name() from public,anon;
grant execute on function public.current_app_school_id() to authenticated;
grant execute on function public.current_app_school_name() to authenticated;

create policy "profile scoped read" on public.profiles
for select to authenticated
using (
 id=auth.uid()
 or public.current_app_role()='super_admin'
 or (
   public.current_app_role()='teacher'
   and (
     created_by=auth.uid()
     or (school_id is not null and school_id=public.current_app_school_id())
     or (school_name is not null and school_name=public.current_app_school_name())
     or exists(select 1 from public.class_members cm join public.classes cl on cl.id=cm.class_id
               where cm.student_id=profiles.id and cl.homeroom_teacher_id=auth.uid())
   )
 )
);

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
          finished_at=coalesce(finished_at,now()),current_question_id=null,question_started_at=null,question_deadline_at=null
    where competition_id=c.id and status in ('playing','waiting','disconnected');
    delete from public.race_question_states where participant_id in (select id from public.competition_participants where competition_id=c.id);
    update public.race_sessions set revoked_at=clock_timestamp() where participant_id in (select id from public.competition_participants where competition_id=c.id) and revoked_at is null;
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
    delete from public.race_question_states where participant_id=p.id;
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id;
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
      (e.config->>(p_difficulty||'_quota'))::integer,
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
    nullif((e.config->>(q.difficulty||'_time_limit_seconds'))::integer,0),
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
    insert into public.questions(owner_id,category,difficulty,prompt,prompt_image,choices,correct_index,explanation,points)
    values(v_uid,v_category,v_difficulty,v_prompt,nullif(trim(item->>'prompt_image'),''),v_choices,v_correct,nullif(trim(item->>'explanation'),''),greatest(0,v_points))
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


-- SINGLE ACTIVE DEVICE SESSION PER PARTICIPANT
create or replace function public.assert_v2_race_session(p_participant_id uuid,p_session_token text)
returns void language plpgsql security definer
set search_path=public,auth,extensions,pg_temp
as $$
begin
 if auth.uid() is null or coalesce(p_session_token,'')='' or not exists(
   select 1 from public.race_sessions rs
   where rs.participant_id=p_participant_id and rs.revoked_at is null
     and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')
 ) then raise exception 'Sesi balapan tidak valid atau sudah digunakan pada perangkat lain. Masuk kembali ke event.'; end if;
end;
$$;
revoke all on function public.assert_v2_race_session(uuid,text) from public,anon,authenticated;

create or replace function public.join_v2_competition(p_event_code text)
returns jsonb language plpgsql security definer
set search_path=public,auth,extensions,pg_temp
as $$
declare
 v_uid uuid:=auth.uid();v_role text;e public.events;c public.competitions;p public.competition_participants;
 v_token text;
begin
 if v_uid is null then raise exception 'Login siswa diperlukan'; end if;
 select role into v_role from public.profiles where id=v_uid;
 if v_role is distinct from 'student' then raise exception 'Hanya akun siswa yang dapat bergabung'; end if;
 select * into e from public.events where code=upper(trim(p_event_code)) for update;
 if not found then raise exception 'Kode event tidak ditemukan'; end if;
 if e.status not in ('waiting','scheduled','active') then raise exception 'Event tidak menerima peserta'; end if;
 if e.class_id is not null and not exists(select 1 from public.class_members cm where cm.class_id=e.class_id and cm.student_id=v_uid) then
   raise exception 'Akun siswa belum terdaftar pada kelas event ini';
 end if;
 select * into c from public.competitions where event_id=e.id and status in ('waiting','active','paused') order by created_at desc limit 1 for update;
 if not found then insert into public.competitions(event_id,title,status) values(e.id,e.title,'waiting') returning * into c; end if;
 select * into p from public.competition_participants where competition_id=c.id and student_id=v_uid for update;
 if c.status='paused' and not found then raise exception 'Kompetisi sedang dijeda dan tidak menerima peserta baru'; end if;
 if not found then
   insert into public.competition_participants(competition_id,student_id,display_name,status)
   select c.id,v_uid,coalesce(nullif(full_name,''),email),case when c.status='waiting' then 'waiting' else 'playing' end from public.profiles where id=v_uid returning * into p;
 else
   if p.status='disqualified' then raise exception 'Akun ini didiskualifikasi dari kompetisi'; end if;
   if p.status='finished' then raise exception 'Kompetisi sudah diselesaikan oleh akun ini'; end if;
   update public.competition_participants set status=case when c.status='waiting' then 'waiting' else 'playing' end where id=p.id returning * into p;
 end if;
 update public.race_sessions set revoked_at=clock_timestamp()
 where participant_id=p.id and revoked_at is null;
 v_token:=encode(gen_random_bytes(32),'hex');
 insert into public.race_sessions(participant_id,session_token_hash,device_label)
 values(p.id,encode(digest(v_token,'sha256'),'hex'),'browser');
 insert into public.activity_logs(actor_id,event_id,action,details)
 values(v_uid,e.id,'participant_joined',jsonb_build_object('competition_id',c.id,'participant_id',p.id));
 return jsonb_build_object('event_id',e.id,'competition_id',c.id,'participant_id',p.id,
   'session_token',v_token,'event_status',e.status,'competition_status',c.status);
end;
$$;
revoke all on function public.join_v2_competition(text) from public,anon;
grant execute on function public.join_v2_competition(text) to authenticated;

drop function if exists public.get_v2_question(uuid);
drop function if exists public.get_v2_question(uuid,text);
drop function if exists public.submit_v2_answer(uuid,uuid,smallint,integer);

create or replace function public.get_v2_question(
  p_participant_id uuid,
  p_session_token text,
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
  v_choices jsonb;
  v_correct smallint;
begin
  if p_difficulty is not null and p_difficulty not in ('turbo','atraksi','kecepatan') then
    raise exception 'Kategori soal tidak valid';
  end if;
  select * into p from public.competition_participants
    where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  perform public.assert_v2_race_session(p.id,p_session_token);
  select * into c from public.competitions where id=p.competition_id;
  select * into e from public.events where id=c.event_id;
  if c.status<>'active' or p.status<>'playing' then raise exception 'Kompetisi belum aktif'; end if;

  if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes) then
    delete from public.race_question_states where participant_id=p.id;
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id;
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
    delete from public.race_question_states where participant_id=p.id;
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
    select shuffled_choices into v_choices from public.race_question_states where participant_id=p.id and question_id=q.id;
    if not found then
      select jsonb_agg(value order by new_idx),max(new_idx) filter(where old_idx=q.correct_index)
      into v_choices,v_correct
      from (select value,ordinality-1 as old_idx,row_number() over(order by random())-1 as new_idx
            from jsonb_array_elements(q.choices) with ordinality) shuffled;
      insert into public.race_question_states(participant_id,question_id,shuffled_choices,correct_shuffled_index)
      values(p.id,q.id,v_choices,v_correct)
      on conflict(participant_id) do update set question_id=excluded.question_id,
        shuffled_choices=excluded.shuffled_choices,correct_shuffled_index=excluded.correct_shuffled_index,created_at=now();
    end if;
    return jsonb_build_object(
      'finished',false,'available',true,
      'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',v_choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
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
      (e.config->>(p_difficulty||'_quota'))::integer,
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
    nullif((e.config->>(q.difficulty||'_time_limit_seconds'))::integer,0),
    nullif((e.config->>'question_time_limit_seconds')::integer,0),
    case q.difficulty when 'turbo' then 30 when 'atraksi' then 45 else 60 end
  ));
  select jsonb_agg(value order by new_idx),max(new_idx) filter(where old_idx=q.correct_index)
  into v_choices,v_correct
  from (select value,ordinality-1 as old_idx,row_number() over(order by random())-1 as new_idx
        from jsonb_array_elements(q.choices) with ordinality) shuffled;
  insert into public.race_question_states(participant_id,question_id,shuffled_choices,correct_shuffled_index)
  values(p.id,q.id,v_choices,v_correct)
  on conflict(participant_id) do update set question_id=excluded.question_id,
    shuffled_choices=excluded.shuffled_choices,correct_shuffled_index=excluded.correct_shuffled_index,created_at=now();
  update public.competition_participants set
    current_question_id=q.id,question_started_at=v_now,
    question_deadline_at=v_now+make_interval(secs=>v_seconds)
  where id=p.id;

  return jsonb_build_object(
    'finished',false,'available',true,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',v_choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
    'time_left_seconds',v_seconds,'question_number',v_answered+1,'total_questions',v_total
  );
end;
$$;


revoke all on function public.get_v2_question(uuid,text,text) from public,anon;
grant execute on function public.get_v2_question(uuid,text,text) to authenticated;

create or replace function public.submit_v2_answer(
  p_participant_id uuid,
  p_question_id uuid,
  p_selected_index smallint,
  p_session_token text,
  p_elapsed_ms integer default null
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
  eq public.event_questions;
  v_correct boolean;
  v_points integer;
  v_total integer;
  v_answered integer;
  v_remaining integer;
  v_elapsed integer;
  v_now timestamptz:=clock_timestamp();
  v_correct_index smallint;
begin
  if p_selected_index is null or p_selected_index not between 0 and 3 then raise exception 'Pilihan jawaban tidak valid'; end if;
  select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  perform public.assert_v2_race_session(p.id,p_session_token);
  select correct_shuffled_index into v_correct_index from public.race_question_states where participant_id=p.id and question_id=p_question_id;
  if not found then raise exception 'Urutan pilihan soal tidak valid atau sesi telah berakhir'; end if;
  if p.status<>'playing' then raise exception 'Peserta tidak sedang bermain'; end if;
  select * into c from public.competitions where id=p.competition_id for update;
  select * into e from public.events where id=c.event_id;
  if c.status<>'active' then raise exception 'Kompetisi tidak aktif'; end if;
  if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes) then
    delete from public.race_question_states where participant_id=p.id;
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id;
    return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
  end if;
  if p.current_question_id is distinct from p_question_id or p.question_deadline_at is null then
    raise exception 'Soal ini bukan soal aktif untuk peserta';
  end if;
  if v_now>p.question_deadline_at then
    if not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
      insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
      values(c.id,p.id,p.current_question_id,null,false,
        greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true);
    end if;
    delete from public.race_question_states where participant_id=p.id;
    update public.competition_participants
      set current_question_id=null,question_started_at=null,question_deadline_at=null,
          wrong_count=wrong_count+1,answered_question_count=answered_question_count+1
      where id=p.id returning * into p;
    select count(*) into v_total from public.event_questions where event_id=c.event_id;
    select count(*) into v_answered from public.answers where participant_id=p.id;
    v_remaining:=greatest(0,v_total-v_answered);
    update public.competition_participants
      set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
          status=case when v_remaining=0 then 'finished' else status end,
          finished_at=case when v_remaining=0 then v_now else finished_at end
      where id=p.id returning * into p;
    return jsonb_build_object('correct',false,'timed_out',true,'score',p.score,
      'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,
      'finished',p.status='finished','remaining',v_remaining,'message','Waktu menjawab habis');
  end if;

  select question_row.* into q
  from public.questions question_row
  join public.event_questions eq_row on eq_row.question_id=question_row.id
  where question_row.id=p_question_id and eq_row.event_id=c.event_id;
  if not found then raise exception 'Soal bukan bagian dari kompetisi ini'; end if;
  if exists(select 1 from public.answers where participant_id=p.id and question_id=q.id) then raise exception 'Jawaban sudah tercatat'; end if;
  select * into eq from public.event_questions where event_id=c.event_id and question_id=q.id;
  v_correct:=(p_selected_index=v_correct_index);
  v_points:=case when v_correct then coalesce(eq.points,q.points,10) else 0 end;
  v_elapsed:=greatest(0,least(3600000,round(extract(epoch from (v_now-p.question_started_at))*1000)::integer));
  insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded)
  values(c.id,p.id,q.id,p_selected_index,v_correct,v_elapsed,v_points);
  delete from public.race_question_states where participant_id=p.id;

  update public.competition_participants set
      score=score+v_points,
      correct_count=correct_count+case when v_correct then 1 else 0 end,
      wrong_count=wrong_count+case when v_correct then 0 else 1 end,
      answered_question_count=answered_question_count+1,
      current_question_id=null,question_started_at=null,question_deadline_at=null
  where id=p.id returning * into p;

  select count(*) into v_total from public.event_questions where event_id=c.event_id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  v_remaining:=greatest(0,v_total-v_answered);
  update public.competition_participants set
      progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
      status=case when v_remaining=0 then 'finished' else status end,
      finished_at=case when v_remaining=0 then v_now else finished_at end
  where id=p.id returning * into p;
  insert into public.scores(competition_id,participant_id,total_points,tie_break_ms)
  values(c.id,p.id,p.score,v_elapsed)
  on conflict(participant_id) do update set total_points=excluded.total_points,tie_break_ms=public.scores.tie_break_ms+excluded.tie_break_ms;
  return jsonb_build_object('correct',v_correct,'points_awarded',v_points,'score',p.score,
    'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,
    'finished',p.status='finished','remaining',v_remaining,'elapsed_ms',v_elapsed);
end;
$$;


revoke all on function public.submit_v2_answer(uuid,uuid,smallint,text,integer) from public,anon;
grant execute on function public.submit_v2_answer(uuid,uuid,smallint,text,integer) to authenticated;

-- Report client-side integrity signals without treating focus loss as proof.
create or replace function public.report_v2_activity(
 p_participant_id uuid,p_session_token text,p_event_type text,p_details jsonb default '{}'::jsonb
) returns void language plpgsql security definer
set search_path=public,auth,pg_temp
as $$
declare p public.competition_participants;c public.competitions;
begin
 select * into p from public.competition_participants where id=p_participant_id and student_id=auth.uid();
 if not found then raise exception 'Peserta tidak ditemukan'; end if;
 perform public.assert_v2_race_session(p.id,p_session_token);
 select * into c from public.competitions where id=p.competition_id;
 if p_event_type not in ('visibility_hidden','window_blur','fullscreen_exit','copy_attempt','paste_attempt','page_hidden','reconnect') then
   raise exception 'Jenis aktivitas tidak valid';
 end if;
 insert into public.anti_cheat_logs(competition_id,participant_id,event_type,severity,details)
 values(c.id,p.id,p_event_type,'warning',coalesce(p_details,'{}'::jsonb));
end;
$$;
revoke all on function public.report_v2_activity(uuid,text,text,jsonb) from public,anon;
grant execute on function public.report_v2_activity(uuid,text,text,jsonb) to authenticated;


-- Prevent starting a competition when configured difficulty quotas cannot be met.
create or replace function public.start_v2_competition(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
 c public.competitions;e public.events;v_uid uuid:=auth.uid();
 v_count integer;v_turbo integer;v_atraksi integer;v_kecepatan integer;
 v_turbo_quota integer;v_atraksi_quota integer;v_kecepatan_quota integer;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if c.status<>'waiting' then raise exception 'Kompetisi harus dalam status menunggu'; end if;
 select count(*) into v_count from public.event_questions where event_id=e.id;
 select count(*) into v_turbo from public.event_questions eq join public.questions q on q.id=eq.question_id where eq.event_id=e.id and q.difficulty='turbo';
 select count(*) into v_atraksi from public.event_questions eq join public.questions q on q.id=eq.question_id where eq.event_id=e.id and q.difficulty='atraksi';
 select count(*) into v_kecepatan from public.event_questions eq join public.questions q on q.id=eq.question_id where eq.event_id=e.id and q.difficulty='kecepatan';
 v_turbo_quota:=coalesce((e.config->>'turbo_quota')::integer,v_turbo);
 v_atraksi_quota:=coalesce((e.config->>'atraksi_quota')::integer,v_atraksi);
 v_kecepatan_quota:=coalesce((e.config->>'kecepatan_quota')::integer,v_kecepatan);
 if v_count=0 then raise exception 'Tambahkan soal terlebih dahulu'; end if;
 if v_turbo<v_turbo_quota or v_atraksi<v_atraksi_quota or v_kecepatan<v_kecepatan_quota then
   raise exception 'Jumlah soal belum memenuhi kuota. Turbo %/%, Atraksi %/%, Kecepatan %/%',v_turbo,v_turbo_quota,v_atraksi,v_atraksi_quota,v_kecepatan,v_kecepatan_quota;
 end if;
 update public.competitions set status='active',started_at=now(),paused_at=null where id=c.id returning * into c;
 update public.events set status='active',starts_at=coalesce(starts_at,now()) where id=e.id;
 update public.competition_participants set status='playing' where competition_id=c.id and status='waiting';
 return jsonb_build_object('competition_id',c.id,'status',c.status,'started_at',c.started_at,'duration_minutes',e.duration_minutes);
end;
$$;
revoke all on function public.start_v2_competition(uuid) from public,anon;
grant execute on function public.start_v2_competition(uuid) to authenticated;


-- Deterministic final tie-break: score, correct answers, then lower total
-- server-measured response time, then finish time and join time.
create or replace function public.lock_v2_results(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare c public.competitions;e public.events;v_uid uuid:=auth.uid();v_rank integer:=0;r record;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found or c.status<>'finished' then raise exception 'Kompetisi harus selesai sebelum hasil dikunci'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if c.result_locked_at is not null then raise exception 'Hasil sudah dikunci'; end if;
 for r in
   select cp.id,cp.score,cp.correct_count,coalesce(s.tie_break_ms,0) as tie_break_ms
   from public.competition_participants cp
   left join public.scores s on s.participant_id=cp.id
   where cp.competition_id=c.id and cp.status<>'disqualified'
   order by cp.score desc,cp.correct_count desc,coalesce(s.tie_break_ms,9223372036854775807) asc,
            cp.finished_at asc nulls last,cp.joined_at asc
 loop
   v_rank:=v_rank+1;
   insert into public.scores(competition_id,participant_id,total_points,tie_break_ms,final_rank,locked_at)
   values(c.id,r.id,r.score,r.tie_break_ms,v_rank,now())
   on conflict(participant_id) do update set total_points=excluded.total_points,
     tie_break_ms=excluded.tie_break_ms,final_rank=excluded.final_rank,locked_at=now();
 end loop;
 update public.competitions set result_locked_at=now() where id=c.id;
 return jsonb_build_object('competition_id',c.id,'locked',true,'participants_ranked',v_rank);
end;
$$;
revoke all on function public.lock_v2_results(uuid) from public,anon;
grant execute on function public.lock_v2_results(uuid) to authenticated;

create or replace function public.review_v2_participant(p_participant_id uuid,p_action text,p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare p public.competition_participants;c public.competitions;e public.events;v_uid uuid:=auth.uid();
begin
 select * into p from public.competition_participants where id=p_participant_id for update;
 if not found then raise exception 'Peserta tidak ditemukan'; end if;
 select * into c from public.competitions where id=p.competition_id;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if c.status not in ('active','paused','waiting') then raise exception 'Kompetisi sudah ditutup'; end if;
 if p_action='disqualify' and p.status in ('playing','waiting','disconnected') then
   update public.competition_participants set status='disqualified' where id=p.id returning * into p;
   delete from public.race_question_states where participant_id=p.id;
   update public.race_sessions set revoked_at=clock_timestamp() where participant_id=p.id and revoked_at is null;
 elsif p_action='restore' and p.status='disqualified' then
   update public.competition_participants set status='playing' where id=p.id returning * into p;
 else raise exception 'Tindakan peserta tidak diizinkan'; end if;
 insert into public.anti_cheat_logs(competition_id,participant_id,event_type,severity,details,reviewed_by,reviewed_at)
 values(c.id,p.id,'teacher_'||p_action,'warning',jsonb_build_object('reason',coalesce(p_reason,'')),v_uid,now());
 return jsonb_build_object('participant_id',p.id,'status',p.status);
end;
$$;
revoke all on function public.review_v2_participant(uuid,text,text) from public,anon;
grant execute on function public.review_v2_participant(uuid,text,text) to authenticated;


-- Rate limit username/email authentication attempts at the server edge.
create table if not exists public.auth_login_attempts(
 identifier_hash text primary key,
 window_started_at timestamptz not null default now(),
 attempts integer not null default 0,
 last_attempt_at timestamptz not null default now()
);
alter table public.auth_login_attempts enable row level security;
revoke all on public.auth_login_attempts from public,anon,authenticated;

create or replace function public.consume_v2_login_attempt(p_identifier_hash text)
returns boolean language plpgsql security definer
set search_path=public,pg_temp
as $$
declare v_attempts integer;
begin
 if coalesce(length(p_identifier_hash),0)<>64 then return false; end if;
 insert into public.auth_login_attempts(identifier_hash,window_started_at,attempts,last_attempt_at)
 values(p_identifier_hash,now(),1,now())
 on conflict(identifier_hash) do update set
   attempts=case when public.auth_login_attempts.window_started_at<now()-interval '15 minutes'
                 then 1 else public.auth_login_attempts.attempts+1 end,
   window_started_at=case when public.auth_login_attempts.window_started_at<now()-interval '15 minutes'
                          then now() else public.auth_login_attempts.window_started_at end,
   last_attempt_at=now()
 returning attempts into v_attempts;
 return v_attempts<=10;
end;
$$;
revoke all on function public.consume_v2_login_attempt(text) from public,anon,authenticated;
grant execute on function public.consume_v2_login_attempt(text) to service_role;


-- Replace event creation RPC with optional class binding.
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
 v_uid uuid:=auth.uid();
 v_role text;
 e public.events;
 c public.competitions;
 v_class public.classes;
 v_event_class_name text;
 v_title text:=trim(coalesce(p_title,''));
 v_code text:=upper(trim(coalesce(p_code,'')));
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
   select * into v_class from public.classes where id=p_class_id and (homeroom_teacher_id=v_uid or v_role='super_admin');
   if not found then raise exception 'Kelas tidak ditemukan atau bukan kewenangan guru ini'; end if;
   v_event_class_name:=v_class.name;
 else
   v_event_class_name:=nullif(trim(coalesce(p_class_name,'')),'');
 end if;
 insert into public.events(teacher_id,title,description,class_id,class_name,code,status,duration_minutes,config)
 values(v_uid,v_title,nullif(trim(coalesce(p_description,'')),''),p_class_id,v_event_class_name,v_code,'waiting',p_duration_minutes,coalesce(p_config,'{}'::jsonb))
 returning * into e;
 insert into public.competitions(event_id,title,status) values(e.id,e.title,'waiting') returning * into c;
 insert into public.activity_logs(actor_id,event_id,action,details)
 values(v_uid,e.id,'event_created',jsonb_build_object('competition_id',c.id,'event_code',e.code));
 return jsonb_build_object('event',to_jsonb(e),'competition',to_jsonb(c));
end;
$$;
revoke all on function public.create_v2_event(text,text,text,text,integer,jsonb,uuid) from public,anon;
grant execute on function public.create_v2_event(text,text,text,text,integer,jsonb,uuid) to authenticated;
