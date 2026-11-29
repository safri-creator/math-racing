-- MATH RACING: START CLOCK SYNCHRONIZATION FIX
-- Apply after the existing Strategy Mode migration.
-- Resets Classic Mode question timers at the exact server-side race start,
-- so time spent waiting in the lobby is not charged against question 1.

create or replace function public.teacher_start_race(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.racing_events;
  v_total_questions integer;
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null then
    raise exception 'Guru harus login';
  end if;

  select * into e
  from public.racing_events
  where id = p_event_id and teacher_id = auth.uid()
  for update;

  if not found then
    raise exception 'Event tidak ditemukan atau bukan milik guru ini';
  end if;

  if e.status <> 'waiting' then
    raise exception 'Event hanya dapat dimulai satu kali saat status menunggu';
  end if;

  select count(*) into v_total_questions
  from public.race_questions
  where event_id = e.id;

  if v_total_questions = 0 then
    raise exception 'Tambahkan soal sebelum memulai balapan';
  end if;

  if e.game_mode = 'strategy' then
    if e.turbo_quota + e.atraksi_quota + e.kecepatan_quota < 1 then
      raise exception 'Total kuota soal harus lebih dari nol';
    end if;

    if (select count(*) from public.race_questions where event_id=e.id and difficulty='turbo') < e.turbo_quota
      or (select count(*) from public.race_questions where event_id=e.id and difficulty='atraksi') < e.atraksi_quota
      or (select count(*) from public.race_questions where event_id=e.id and difficulty='kecepatan') < e.kecepatan_quota then
      raise exception 'Jumlah soal pada kategori belum memenuhi kuota balapan';
    end if;
  end if;

  update public.racing_events
  set status = 'active',
      race_started_at = v_now,
      race_ends_at = v_now + make_interval(mins => total_duration_minutes)
  where id = e.id
  returning * into e;

  -- Participants who joined before the teacher started receive a fresh
  -- Classic Mode question timer from the official race start.
  update public.race_players
  set current_question_started_at = v_now
  where event_id = e.id
    and status = 'playing'
    and disqualified = false;

  return jsonb_build_object(
    'id', e.id,
    'status', e.status,
    'race_started_at', e.race_started_at,
    'race_ends_at', e.race_ends_at
  );
end;
$$;

revoke all on function public.teacher_start_race(uuid) from public;
grant execute on function public.teacher_start_race(uuid) to authenticated;
