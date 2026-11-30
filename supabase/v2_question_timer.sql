-- MATH RACING V2 SERVER TIMER / DIFFICULTY ROUTING
-- Apply after v2_core_schema.sql and v2_competition_rpcs.sql.
alter table public.competition_participants
  add column if not exists current_question_id uuid references public.questions(id) on delete set null,
  add column if not exists question_started_at timestamptz,
  add column if not exists question_deadline_at timestamptz,
  add column if not exists answered_question_count integer not null default 0;
alter table public.answers alter column selected_index drop not null;
alter table public.answers add column if not exists timed_out boolean not null default false;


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

  -- Repeated fetches of the current question do not reset its timer.
  if p.current_question_id is not null
     and (p_difficulty is null or exists(select 1 from public.questions where id=p.current_question_id and difficulty=p_difficulty))
     and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
    select * into q from public.questions where id=p.current_question_id;
    return jsonb_build_object(
      'finished',false,'available',true,
      'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
      'time_left_seconds',greatest(0,ceil(extract(epoch from (p.question_deadline_at-v_now)))::integer),
      'question_number',p.answered_question_count+1
    );
  end if;

  select count(*) into v_total from public.event_questions where event_id=e.id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  if v_answered>=v_total then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),progress=100 where id=p.id;
    return jsonb_build_object('finished',true);
  end if;

  select question_row.* into q
  from public.event_questions eq
  join public.questions question_row on question_row.id=eq.question_id
  where eq.event_id=e.id
    and (p_difficulty is null or question_row.difficulty=p_difficulty)
    and not exists(select 1 from public.answers a where a.participant_id=p.id and a.question_id=question_row.id)
  order by random()
  limit 1;

  if not found then
    return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,'message','Tidak ada soal tersisa pada tingkat ini. Pilih tingkat lain.');
  end if;

  v_seconds:=greatest(10,coalesce(
    nullif((e.config->>'question_time_limit_seconds')::integer,0),
    case q.difficulty when 'turbo' then 30 when 'atraksi' then 45 else 60 end
  ));
  update public.competition_participants set
    current_question_id=q.id,
    question_started_at=v_now,
    question_deadline_at=v_now+make_interval(secs=>v_seconds)
  where id=p.id;

  return jsonb_build_object(
    'finished',false,'available',true,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
    'time_left_seconds',v_seconds,
    'question_number',v_answered+1
  );
end;
$$;
revoke all on function public.get_v2_question(uuid,text) from public,anon;
grant execute on function public.get_v2_question(uuid,text) to authenticated;

create or replace function public.submit_v2_answer(
  p_participant_id uuid,
  p_question_id uuid,
  p_selected_index smallint,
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
begin
  if p_selected_index not between 0 and 3 then raise exception 'Pilihan jawaban tidak valid'; end if;
  select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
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
  if v_now>p.question_deadline_at then
    if not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
      insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
      values(c.id,p.id,p.current_question_id,null,false,
        greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true);
    end if;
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
  v_correct:=(p_selected_index=q.correct_index);
  v_points:=case when v_correct then coalesce(eq.points,q.points,10) else 0 end;
  v_elapsed:=greatest(0,least(3600000,round(extract(epoch from (v_now-p.question_started_at))*1000)::integer));
  insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded)
  values(c.id,p.id,q.id,p_selected_index,v_correct,v_elapsed,v_points);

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
revoke all on function public.submit_v2_answer(uuid,uuid,smallint,integer) from public,anon;
grant execute on function public.submit_v2_answer(uuid,uuid,smallint,integer) to authenticated;
