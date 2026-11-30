-- MATH RACING: REUSABLE STUDENT SIGN-IN / RESUME EXISTING PARTICIPANT
-- Run once in Supabase SQL Editor. Does not reset progress or answers.
create or replace function public.join_race(
  p_code text,
  p_name text,
  p_class text,
  p_school text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  e public.racing_events;
  p public.race_players;
  v_token text;
begin
  if length(trim(coalesce(p_code,''))) = 0
     or length(trim(coalesce(p_name,''))) = 0
     or length(trim(coalesce(p_class,''))) = 0
     or length(trim(coalesce(p_school,''))) = 0 then
    raise exception 'Kode, nama, kelas, dan sekolah wajib diisi';
  end if;

  select * into e
  from public.racing_events
  where code = upper(trim(p_code));

  if not found then raise exception 'Kode tidak ditemukan'; end if;
  if e.status not in ('waiting','active') then raise exception 'Event sudah ditutup'; end if;

  v_token := encode(gen_random_bytes(32), 'hex');

  -- Reuse the same participant row for the same event and student name.
  -- Reissuing the token invalidates the previous browser session, while
  -- preserving answers, progress, question index, and disqualification state.
  select * into p
  from public.race_players
  where event_id = e.id
    and lower(trim(name)) = lower(trim(p_name))
  order by joined_at
  limit 1
  for update;

  if found then
    update public.race_players
    set class_name = trim(p_class),
        school = trim(p_school),
        session_token_hash = encode(digest(v_token, 'sha256'), 'hex')
    where id = p.id
    returning * into p;
  else
    insert into public.race_players(
      event_id, name, class_name, school, session_token_hash, status,
      current_question_index, current_question_started_at
    ) values (
      e.id, trim(p_name), trim(p_class), trim(p_school),
      encode(digest(v_token, 'sha256'), 'hex'), 'playing', 0, now()
    )
    returning * into p;
  end if;

  return jsonb_build_object(
    'player', to_jsonb(p) - 'session_token_hash',
    'session_token', v_token,
    'event', jsonb_build_object(
      'id', e.id,
      'title', e.title,
      'status', e.status,
      'code', e.code,
      'anti_cheat_enabled', e.anti_cheat_enabled,
      'strict_mode', e.strict_mode,
      'require_fullscreen', e.require_fullscreen,
      'log_focus_changes', e.log_focus_changes,
      'question_time_limit_seconds', e.question_time_limit_seconds,
      'game_mode', e.game_mode,
      'total_duration_minutes', e.total_duration_minutes,
      'turbo_quota', e.turbo_quota,
      'atraksi_quota', e.atraksi_quota,
      'kecepatan_quota', e.kecepatan_quota,
      'turbo_time_limit_seconds', e.turbo_time_limit_seconds,
      'atraksi_time_limit_seconds', e.atraksi_time_limit_seconds,
      'kecepatan_time_limit_seconds', e.kecepatan_time_limit_seconds,
      'race_started_at', e.race_started_at,
      'race_ends_at', e.race_ends_at
    ),
    'resumed', p.joined_at < now() - interval '2 seconds'
  );
end;
$$;

revoke all on function public.join_race(text,text,text,text) from public;
grant execute on function public.join_race(text,text,text,text) to anon, authenticated;
