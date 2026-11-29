-- MATH RACING STRATEGY MODE MIGRATION
-- Run AFTER schema.sql, anti_cheat.sql, and locked_exam.sql.
-- Safe to re-run: columns/functions are created idempotently.

alter table public.racing_events
  add column if not exists game_mode text not null default 'strategy',
  add column if not exists total_duration_minutes integer not null default 10,
  add column if not exists turbo_quota integer not null default 10,
  add column if not exists atraksi_quota integer not null default 10,
  add column if not exists kecepatan_quota integer not null default 10,
  add column if not exists turbo_time_limit_seconds integer not null default 30,
  add column if not exists atraksi_time_limit_seconds integer not null default 45,
  add column if not exists kecepatan_time_limit_seconds integer not null default 60,
  add column if not exists race_started_at timestamptz,
  add column if not exists race_ends_at timestamptz;

alter table public.race_questions
  add column if not exists difficulty text not null default 'turbo';

alter table public.race_players
  add column if not exists turbo_answered integer not null default 0,
  add column if not exists atraksi_answered integer not null default 0,
  add column if not exists kecepatan_answered integer not null default 0,
  add column if not exists strategy_question_id uuid references public.race_questions(id) on delete set null,
  add column if not exists strategy_question_started_at timestamptz;

alter table public.race_answers
  alter column answer_index drop not null,
  add column if not exists elapsed_ms integer not null default 0;

-- Backfill category counters for existing Strategy Mode participants.
update public.race_players p set
  turbo_answered=(select count(*) from public.race_answers a join public.race_questions q on q.id=a.question_id where a.player_id=p.id and q.difficulty='turbo'),
  atraksi_answered=(select count(*) from public.race_answers a join public.race_questions q on q.id=a.question_id where a.player_id=p.id and q.difficulty='atraksi'),
  kecepatan_answered=(select count(*) from public.race_answers a join public.race_questions q on q.id=a.question_id where a.player_id=p.id and q.difficulty='kecepatan')
from public.racing_events e
where e.id=p.event_id and e.game_mode='strategy';

-- Keep values constrained even on older databases.
do $$
begin
  if not exists (select 1 from pg_constraint where conname='racing_events_game_mode_check') then
    alter table public.racing_events add constraint racing_events_game_mode_check
      check (game_mode in ('strategy','classic'));
  end if;
  if not exists (select 1 from pg_constraint where conname='race_questions_difficulty_check') then
    alter table public.race_questions add constraint race_questions_difficulty_check
      check (difficulty in ('turbo','atraksi','kecepatan'));
  end if;
  if not exists (select 1 from pg_constraint where conname='racing_events_strategy_limits_check') then
    alter table public.racing_events add constraint racing_events_strategy_limits_check
      check (total_duration_minutes between 1 and 240
        and turbo_quota between 0 and 500 and atraksi_quota between 0 and 500
        and kecepatan_quota between 0 and 500
        and turbo_time_limit_seconds between 1 and 600
        and atraksi_time_limit_seconds between 1 and 600
        and kecepatan_time_limit_seconds between 1 and 600);
  end if;
end $$;

create or replace function public.teacher_start_race(p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  e public.racing_events;
  v_total_questions integer;
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null then raise exception 'Guru harus login'; end if;
  select * into e from public.racing_events
    where id=p_event_id and teacher_id=auth.uid() for update;
  if not found then raise exception 'Event tidak ditemukan atau bukan milik guru ini'; end if;
  if e.status <> 'waiting' then raise exception 'Event hanya dapat dimulai satu kali saat status menunggu'; end if;

  select count(*) into v_total_questions from public.race_questions where event_id=e.id;
  if v_total_questions=0 then raise exception 'Tambahkan soal sebelum memulai balapan'; end if;

  if e.game_mode='strategy' then
    if e.turbo_quota+e.atraksi_quota+e.kecepatan_quota<1 then
      raise exception 'Total kuota soal harus lebih dari nol';
    end if;
    if (select count(*) from public.race_questions where event_id=e.id and difficulty='turbo') < e.turbo_quota
      or (select count(*) from public.race_questions where event_id=e.id and difficulty='atraksi') < e.atraksi_quota
      or (select count(*) from public.race_questions where event_id=e.id and difficulty='kecepatan') < e.kecepatan_quota then
      raise exception 'Jumlah soal pada kategori belum memenuhi kuota balapan';
    end if;
  end if;

  update public.racing_events
    set status='active', race_started_at=v_now,
        race_ends_at=v_now + make_interval(mins => total_duration_minutes)
    where id=e.id
    returning * into e;

  return jsonb_build_object('id',e.id,'status',e.status,
    'race_started_at',e.race_started_at,'race_ends_at',e.race_ends_at);
end;
$$;
revoke all on function public.teacher_start_race(uuid) from public;
grant execute on function public.teacher_start_race(uuid) to authenticated;

create or replace function public.get_player_event_info(p_player_id uuid,p_session_token text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  p public.race_players;
  e public.racing_events;
  v_hash text;
begin
  if p_session_token is null or length(p_session_token)<32 then raise exception 'Sesi peserta tidak valid'; end if;
  v_hash:=encode(digest(p_session_token,'sha256'),'hex');
  select * into p from public.race_players where id=p_player_id and session_token_hash=v_hash;
  if not found then raise exception 'Sesi peserta tidak sah'; end if;
  select * into e from public.racing_events where id=p.event_id;
  if not found then raise exception 'Event tidak ditemukan'; end if;

  return jsonb_build_object(
    'id',e.id,'title',e.title,'code',e.code,'class_name',e.class_name,'status',e.status,
    'game_mode',e.game_mode,'total_duration_minutes',e.total_duration_minutes,
    'turbo_quota',e.turbo_quota,'atraksi_quota',e.atraksi_quota,'kecepatan_quota',e.kecepatan_quota,
    'turbo_time_limit_seconds',e.turbo_time_limit_seconds,
    'atraksi_time_limit_seconds',e.atraksi_time_limit_seconds,
    'kecepatan_time_limit_seconds',e.kecepatan_time_limit_seconds,
    'race_started_at',e.race_started_at,'race_ends_at',e.race_ends_at,
    'question_time_limit_seconds',e.question_time_limit_seconds,
    'anti_cheat_enabled',e.anti_cheat_enabled,'strict_mode',e.strict_mode,
    'require_fullscreen',e.require_fullscreen,'log_focus_changes',e.log_focus_changes
  );
end;
$$;
revoke all on function public.get_player_event_info(uuid,text) from public;
grant execute on function public.get_player_event_info(uuid,text) to anon,authenticated;

create or replace function public.get_race_questions_teacher(p_event_id uuid)
returns table(id uuid,prompt text,choices jsonb,correct_index integer,position integer,difficulty text)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not exists(
    select 1 from public.racing_events where racing_events.id=p_event_id and teacher_id=auth.uid()
  ) then raise exception 'Tidak memiliki akses ke event ini'; end if;

  return query
    select q.id,q.prompt,q.choices,q.correct_index,q.position,q.difficulty
    from public.race_questions q where q.event_id=p_event_id order by q.position;
end;
$$;
revoke all on function public.get_race_questions_teacher(uuid) from public;
grant execute on function public.get_race_questions_teacher(uuid) to authenticated;

create or replace function public.get_next_strategy_question(
  p_player_id uuid,p_session_token text,p_difficulty text
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  p public.race_players;
  e public.racing_events;
  q public.race_questions;
  v_hash text;
  v_quota integer;
  v_answered integer;
  v_limit integer;
begin
  if p_difficulty not in ('turbo','atraksi','kecepatan') then raise exception 'Kategori soal tidak valid'; end if;
  v_hash:=encode(digest(p_session_token,'sha256'),'hex');
  select * into p from public.race_players where id=p_player_id and session_token_hash=v_hash for update;
  if not found then raise exception 'Sesi peserta tidak sah'; end if;
  if p.disqualified or p.status<>'playing' then raise exception 'Peserta tidak dapat melanjutkan race'; end if;
  select * into e from public.racing_events where id=p.event_id;
  if e.status<>'active' then raise exception 'Balapan belum dimulai atau sudah selesai'; end if;
  if e.race_ends_at is not null and clock_timestamp()>=e.race_ends_at then
    return jsonb_build_object('finished',true,'reason','Waktu balapan habis');
  end if;

  v_quota:=case p_difficulty when 'turbo' then e.turbo_quota when 'atraksi' then e.atraksi_quota else e.kecepatan_quota end;
  v_answered:=case p_difficulty when 'turbo' then p.turbo_answered when 'atraksi' then p.atraksi_answered else p.kecepatan_answered end;
  v_limit:=case p_difficulty when 'turbo' then e.turbo_time_limit_seconds when 'atraksi' then e.atraksi_time_limit_seconds else e.kecepatan_time_limit_seconds end;

  if v_answered>=v_quota then raise exception 'Kuota kategori ini sudah terpenuhi'; end if;

  -- Never reset the server-side timer by requesting another question repeatedly.
  if p.strategy_question_id is not null and p.strategy_question_started_at is not null then
    select * into q from public.race_questions where id=p.strategy_question_id and event_id=e.id;
    if found then
      v_limit:=case q.difficulty when 'turbo' then e.turbo_time_limit_seconds when 'atraksi' then e.atraksi_time_limit_seconds else e.kecepatan_time_limit_seconds end;
      return jsonb_build_object(
        'finished',false,
        'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'choices',q.choices,'difficulty',q.difficulty),
        'time_limit_seconds',greatest(0,ceil(v_limit-(extract(epoch from (clock_timestamp()-p.strategy_question_started_at))))::integer),
        'race_ends_at',e.race_ends_at
      );
    end if;
  end if;

  select * into q from public.race_questions
    where event_id=e.id and difficulty=p_difficulty
      and not exists(select 1 from public.race_answers a where a.player_id=p.id and a.question_id=race_questions.id)
    order by position limit 1;
  if not found then raise exception 'Soal kategori ini belum cukup atau sudah habis'; end if;

  update public.race_players set strategy_question_id=q.id,strategy_question_started_at=clock_timestamp()
    where id=p.id;

  return jsonb_build_object(
    'finished',false,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'choices',q.choices,'difficulty',q.difficulty),
    'time_limit_seconds',v_limit,
    'race_ends_at',e.race_ends_at
  );
end;
$$;
revoke all on function public.get_next_strategy_question(uuid,text,text) from public;
grant execute on function public.get_next_strategy_question(uuid,text,text) to anon,authenticated;

create or replace function public.submit_strategy_answer(
  p_player_id uuid,p_question_id uuid,p_answer integer,p_session_token text
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  p public.race_players;
  e public.racing_events;
  q public.race_questions;
  v_hash text;
  v_elapsed integer;
  v_limit integer;
  v_correct boolean;
  v_total_quota integer;
  v_answered_total integer;
  v_progress numeric;
  v_turbo integer;
  v_atraksi integer;
  v_kecepatan integer;
begin
  v_hash:=encode(digest(p_session_token,'sha256'),'hex');
  select * into p from public.race_players where id=p_player_id and session_token_hash=v_hash for update;
  if not found then raise exception 'Sesi peserta tidak sah'; end if;
  if p.disqualified or p.status<>'playing' then raise exception 'Peserta tidak dapat melanjutkan race'; end if;
  select * into e from public.racing_events where id=p.event_id;
  if e.status<>'active' then raise exception 'Balapan belum aktif'; end if;
  if e.race_ends_at is not null and clock_timestamp()>=e.race_ends_at then raise exception 'Waktu balapan sudah habis'; end if;
  if p.strategy_question_id is distinct from p_question_id or p.strategy_question_started_at is null then
    raise exception 'Soal tidak cocok dengan sesi aktif';
  end if;

  select * into q from public.race_questions where id=p_question_id and event_id=p.event_id;
  if not found then raise exception 'Soal tidak valid'; end if;
  v_limit:=case q.difficulty when 'turbo' then e.turbo_time_limit_seconds when 'atraksi' then e.atraksi_time_limit_seconds else e.kecepatan_time_limit_seconds end;
  v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-p.strategy_question_started_at))*1000)::integer);
  if p_answer is null and v_elapsed<v_limit*1000 then raise exception 'Waktu soal belum habis'; end if;
  if p_answer is not null and v_elapsed>=v_limit*1000 then raise exception 'Waktu soal sudah habis'; end if;
  if p_answer is not null and (p_answer<0 or p_answer>=jsonb_array_length(q.choices)) then raise exception 'Pilihan jawaban tidak valid'; end if;

  v_correct:=p_answer is not null and p_answer=q.correct_index;
  insert into public.race_answers(player_id,question_id,answer_index,is_correct,elapsed_ms)
    values(p.id,q.id,p_answer,v_correct,v_elapsed);

  v_turbo:=p.turbo_answered + case when q.difficulty='turbo' then 1 else 0 end;
  v_atraksi:=p.atraksi_answered + case when q.difficulty='atraksi' then 1 else 0 end;
  v_kecepatan:=p.kecepatan_answered + case when q.difficulty='kecepatan' then 1 else 0 end;
  v_total_quota:=e.turbo_quota+e.atraksi_quota+e.kecepatan_quota;
  v_answered_total:=v_turbo+v_atraksi+v_kecepatan;

  update public.race_players set
    turbo_answered=v_turbo,atraksi_answered=v_atraksi,kecepatan_answered=v_kecepatan,
    correct_count=correct_count+case when v_correct then 1 else 0 end,
    wrong_count=wrong_count+case when p_answer is not null and not v_correct then 1 else 0 end,
    unanswered_count=unanswered_count+case when p_answer is null then 1 else 0 end,
    strategy_question_id=null,strategy_question_started_at=null,
    progress=case when v_total_quota=0 then 100 else least(100,(
      select coalesce(sum(case when a.is_correct then
        greatest(0.25,1-(a.elapsed_ms::numeric /
          greatest(case qq.difficulty when 'turbo' then e.turbo_time_limit_seconds when 'atraksi' then e.atraksi_time_limit_seconds else e.kecepatan_time_limit_seconds end*1000,1))*0.5)
        else 0 end),0) * 100 / v_total_quota
      from public.race_answers a join public.race_questions qq on qq.id=a.question_id
      where a.player_id=p.id
    ) end
    where id=p.id returning * into p;

  if v_total_quota>0 and v_answered_total>=v_total_quota then
    update public.race_players set status='finished' where id=p.id returning * into p;
  end if;

  return jsonb_build_object(
    'correct',v_correct,'correct_count',p.correct_count,'wrong_count',p.wrong_count,
    'turbo_answered',p.turbo_answered,'atraksi_answered',p.atraksi_answered,
    'kecepatan_answered',p.kecepatan_answered,'progress',p.progress,
    'finished',p.status='finished','elapsed_ms',v_elapsed
  );
end;
$$;
revoke all on function public.submit_strategy_answer(uuid,uuid,integer,text) from public;
grant execute on function public.submit_strategy_answer(uuid,uuid,integer,text) to anon,authenticated;
