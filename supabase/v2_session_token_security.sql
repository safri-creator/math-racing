-- MATH RACING V2 SESSION-BOUND GAMEPLAY
-- The browser receives one random opaque token; only its SHA-256 digest is stored.
-- Every gameplay RPC validates that token against the active race session.

create unique index if not exists race_sessions_one_active_per_participant
on public.race_sessions(participant_id) where revoked_at is null;

drop function if exists public.join_v2_competition(text);
create or replace function public.join_v2_competition(p_event_code text)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_role text;
  e public.events;
  c public.competitions;
  p public.competition_participants;
  v_token text;
begin
  if v_uid is null then raise exception 'Login siswa diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role<>'student' then raise exception 'Hanya akun siswa yang dapat bergabung'; end if;

  select * into e from public.events where code=upper(trim(p_event_code)) for update;
  if not found then raise exception 'Kode event tidak ditemukan'; end if;
  if e.status not in ('waiting','scheduled','active') then raise exception 'Event tidak menerima peserta'; end if;
  if e.class_id is not null and not exists(
    select 1 from public.class_members cm where cm.class_id=e.class_id and cm.student_id=v_uid
  ) then raise exception 'Event ini khusus untuk kelas yang ditentukan'; end if;

  select * into c from public.competitions
  where event_id=e.id and status in ('waiting','active','paused')
  order by created_at desc limit 1 for update;
  if not found then
    insert into public.competitions(event_id,title,status)
    values(e.id,e.title,'waiting') returning * into c;
  end if;
  if c.status='paused' then raise exception 'Kompetisi sedang dijeda. Tunggu guru melanjutkan.'; end if;
  if c.status<>'waiting' and c.status<>'active' then raise exception 'Kompetisi telah ditutup'; end if;

  select * into p from public.competition_participants
  where competition_id=c.id and student_id=v_uid for update;
  if not found then
    insert into public.competition_participants(competition_id,student_id,display_name,status)
    select c.id,v_uid,coalesce(nullif(full_name,''),email),'playing'
    from public.profiles where id=v_uid returning * into p;
  else
    if p.status='disqualified' then raise exception 'Akun ini didiskualifikasi dari kompetisi'; end if;
    if p.status='finished' then raise exception 'Kompetisi sudah diselesaikan oleh akun ini'; end if;
    update public.competition_participants set status=case when c.status='active' then 'playing' else 'waiting' end
    where id=p.id returning * into p;
  end if;

  update public.race_sessions set revoked_at=now()
  where participant_id=p.id and revoked_at is null;
  v_token:=encode(gen_random_bytes(32),'hex');
  insert into public.race_sessions(participant_id,session_token_hash,device_label)
  values(p.id,encode(digest(v_token,'sha256'),'hex'),'web');

  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_uid,e.id,'participant_joined',jsonb_build_object('competition_id',c.id,'participant_id',p.id));

  return jsonb_build_object(
    'event_id',e.id,'competition_id',c.id,'participant_id',p.id,
    'session_token',v_token,'event_status',e.status,'competition_status',c.status
  );
end;
$$;
revoke all on function public.join_v2_competition(text) from public,anon;
grant execute on function public.join_v2_competition(text) to authenticated;

drop function if exists public.get_v2_question(uuid);
drop function if exists public.get_v2_question(uuid,text);
create or replace function public.get_v2_question(
  p_participant_id uuid,
  p_session_token text,
  p_difficulty text default null
) returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  e public.events;
  q public.questions;
  v_total integer;
  v_answered integer;
  v_level_answered integer;
  v_level_quota integer;
  v_seconds integer;
  v_now timestamptz:=clock_timestamp();
begin
  if v_uid is null or coalesce(length(p_session_token),0)<32 then raise exception 'Sesi tidak valid'; end if;
  if p_difficulty is not null and p_difficulty not in ('turbo','atraksi','kecepatan') then raise exception 'Kategori soal tidak valid'; end if;

  select * into p from public.competition_participants
  where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  if not exists(select 1 from public.race_sessions rs
    where rs.participant_id=p.id and rs.revoked_at is null
      and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')) then
    raise exception 'Sesi balapan tidak sah atau sudah digantikan perangkat lain';
  end if;
  update public.race_sessions set last_seen_at=v_now
  where participant_id=p.id and revoked_at is null;

  select * into c from public.competitions where id=p.competition_id;
  select * into e from public.events where id=c.event_id;
  if c.status<>'active' or p.status<>'playing' then raise exception 'Kompetisi belum aktif'; end if;
  if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes) then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now) where id=p.id;
    return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
  end if;

  -- A question deadline is authoritative. Expired questions are recorded as wrong
  -- exactly once before the next question is issued.
  if p.current_question_id is not null
     and p.question_deadline_at is not null
     and v_now>p.question_deadline_at
     and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
    insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
    values(c.id,p.id,p.current_question_id,null,false,
      greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true)
    on conflict do nothing;
    update public.competition_participants set wrong_count=wrong_count+1,
      answered_question_count=answered_question_count+1,
      current_question_id=null,question_started_at=null,question_deadline_at=null
    where id=p.id returning * into p;
  end if;

  -- Re-fetching the current active question never resets its deadline.
  if p.current_question_id is not null
     and (p_difficulty is null or exists(select 1 from public.questions where id=p.current_question_id and difficulty=p_difficulty))
     and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
    select * into q from public.questions where id=p.current_question_id;
    return jsonb_build_object('finished',false,'available',true,
      'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
      'time_left_seconds',greatest(0,ceil(extract(epoch from (p.question_deadline_at-v_now)))::integer),
      'question_number',p.answered_question_count+1);
  end if;

  select count(*) into v_total from public.event_questions where event_id=e.id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  if v_answered>=v_total then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),progress=100 where id=p.id;
    return jsonb_build_object('finished',true);
  end if;

  if p_difficulty is not null then
    select count(*) into v_level_answered
    from public.answers a join public.questions qq on qq.id=a.question_id
    where a.participant_id=p.id and qq.difficulty=p_difficulty;
    v_level_quota:=coalesce((e.config->>(p_difficulty||'_quota'))::integer,0);
    if v_level_answered>=v_level_quota then
      return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,
        'message','Kuota kategori ini sudah habis. Pilih tingkat lain.');
    end if;
  end if;

  select question_row.* into q
  from public.event_questions eq join public.questions question_row on question_row.id=eq.question_id
  where eq.event_id=e.id
    and (p_difficulty is null or question_row.difficulty=p_difficulty)
    and not exists(select 1 from public.answers a where a.participant_id=p.id and a.question_id=question_row.id)
  order by random() limit 1;

  if not found then
    return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,
      'message','Tidak ada soal tersisa pada tingkat ini. Pilih tingkat lain.');
  end if;

  v_seconds:=greatest(10,coalesce(
    nullif((e.config->>(q.difficulty||'_time_limit_seconds'))::integer,0),
    case q.difficulty when 'turbo' then 30 when 'atraksi' then 45 else 60 end
  ));
  update public.competition_participants set current_question_id=q.id,
    question_started_at=v_now,question_deadline_at=v_now+make_interval(secs=>v_seconds)
  where id=p.id;

  return jsonb_build_object('finished',false,'available',true,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
    'time_left_seconds',v_seconds,'question_number',v_answered+1,'total_questions',v_total);
end;
$$;
revoke all on function public.get_v2_question(uuid,text,text) from public,anon;
grant execute on function public.get_v2_question(uuid,text,text) to authenticated;

drop function if exists public.submit_v2_answer(uuid,uuid,smallint,integer);
drop function if exists public.submit_v2_answer(uuid,uuid,smallint,text,integer);
create or replace function public.submit_v2_answer(
  p_participant_id uuid,
  p_question_id uuid,
  p_selected_index smallint,
  p_session_token text,
  p_elapsed_ms integer default null
) returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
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
begin
  if v_uid is null or coalesce(length(p_session_token),0)<32 then raise exception 'Sesi tidak valid'; end if;
  if p_selected_index not between 0 and 3 then raise exception 'Pilihan jawaban tidak valid'; end if;
  select * into p from public.competition_participants
  where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  if not exists(select 1 from public.race_sessions rs where rs.participant_id=p.id
    and rs.revoked_at is null and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')) then
    raise exception 'Sesi balapan tidak sah atau sudah digantikan perangkat lain';
  end if;
  if p.status<>'playing' then raise exception 'Peserta tidak sedang bermain'; end if;
  select * into c from public.competitions where id=p.competition_id for update;
  select * into e from public.events where id=c.event_id;
  if c.status<>'active' then raise exception 'Kompetisi tidak aktif'; end if;
  if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes) then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now) where id=p.id;
    return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
  end if;
  if p.current_question_id is distinct from p_question_id or p.question_deadline_at is null then
    raise exception 'Soal ini bukan soal aktif untuk peserta';
  end if;
  if exists(select 1 from public.answers where participant_id=p.id and question_id=p_question_id) then
    raise exception 'Jawaban untuk soal ini sudah tercatat';
  end if;
  if v_now>p.question_deadline_at then
    insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
    values(c.id,p.id,p_question_id,null,false,
      greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true)
    on conflict do nothing;
    update public.competition_participants set wrong_count=wrong_count+1,answered_question_count=answered_question_count+1,
      current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id returning * into p;
    select count(*) into v_total from public.event_questions where event_id=c.event_id;
    select count(*) into v_answered from public.answers where participant_id=p.id;
    v_remaining:=greatest(0,v_total-v_answered);
    update public.competition_participants set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
      status=case when v_remaining=0 then 'finished' else status end,
      finished_at=case when v_remaining=0 then v_now else finished_at end
    where id=p.id returning * into p;
    return jsonb_build_object('correct',false,'timed_out',true,'score',p.score,
      'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,
      'finished',p.status='finished','remaining',v_remaining,'message','Waktu menjawab habis');
  end if;

  select question_row.* into q from public.questions question_row
  join public.event_questions eq_row on eq_row.question_id=question_row.id
  where question_row.id=p_question_id and eq_row.event_id=c.event_id;
  if not found then raise exception 'Soal bukan bagian dari kompetisi ini'; end if;
  select * into eq from public.event_questions where event_id=c.event_id and question_id=q.id;
  v_correct:=(p_selected_index=q.correct_index);
  v_points:=case when v_correct then coalesce(eq.points,q.points,10) else 0 end;
  v_elapsed:=greatest(0,least(3600000,round(extract(epoch from (v_now-p.question_started_at))*1000)::integer));
  insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded)
  values(c.id,p.id,q.id,p_selected_index,v_correct,v_elapsed,v_points);

  update public.competition_participants set score=score+v_points,
    correct_count=correct_count+case when v_correct then 1 else 0 end,
    wrong_count=wrong_count+case when v_correct then 0 else 1 end,
    answered_question_count=answered_question_count+1,
    current_question_id=null,question_started_at=null,question_deadline_at=null
  where id=p.id returning * into p;

  select count(*) into v_total from public.event_questions where event_id=c.event_id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  v_remaining:=greatest(0,v_total-v_answered);
  update public.competition_participants set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
    status=case when v_remaining=0 then 'finished' else status end,
    finished_at=case when v_remaining=0 then v_now else finished_at end
  where id=p.id returning * into p;
  update public.race_sessions set last_seen_at=v_now where participant_id=p.id and revoked_at is null;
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
