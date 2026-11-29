-- MATH RACING: REPAIR ONLY THE ITEMS REPORTED MISSING BY diagnose.sql
-- Safe to run on an existing database. Does not drop tables, rows, or policies unrelated to recovery.

begin;

-- Anti-cheat event settings missing from this database.
alter table public.racing_events
  add column if not exists anti_cheat_enabled boolean not null default true,
  add column if not exists strict_mode boolean not null default true,
  add column if not exists require_fullscreen boolean not null default true,
  add column if not exists log_focus_changes boolean not null default true;

-- Classic-mode finish timestamp and Strategy Mode active-question state.
alter table public.race_players
  add column if not exists finished_at timestamptz,
  add column if not exists strategy_question_id uuid references public.race_questions(id) on delete set null,
  add column if not exists strategy_question_started_at timestamptz;

-- Teacher recovery audit trail.
create table if not exists public.race_recovery_actions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.racing_events(id) on delete cascade,
  player_id uuid not null references public.race_players(id) on delete cascade,
  teacher_id uuid not null references auth.users(id),
  reason text not null,
  recovered_at timestamptz not null default now()
);

alter table public.race_recovery_actions enable row level security;

drop policy if exists "teachers view recovery actions" on public.race_recovery_actions;
create policy "teachers view recovery actions"
  on public.race_recovery_actions
  for select to authenticated
  using (
    exists (
      select 1 from public.racing_events e
      where e.id = event_id and e.teacher_id = auth.uid()
    )
  );

revoke all on public.race_recovery_actions from anon, authenticated;
grant select on public.race_recovery_actions to authenticated;

-- Restore the teacher-only recovery RPC.
-- A strategy question already in progress is retained, but its server timer restarts
-- at recovery time so the participant is not immediately timed out.
create or replace function public.teacher_recover_player(
  p_player_id uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.race_players;
  e public.racing_events;
begin
  if auth.uid() is null then
    raise exception 'Guru harus login';
  end if;

  select * into p
  from public.race_players
  where id = p_player_id
  for update;

  if not found then
    raise exception 'Peserta tidak ditemukan';
  end if;

  select * into e
  from public.racing_events
  where id = p.event_id and teacher_id = auth.uid();

  if not found then
    raise exception 'Tidak memiliki akses ke event ini';
  end if;

  if p.status <> 'disqualified' or not p.disqualified then
    raise exception 'Peserta bukan peserta diskualifikasi';
  end if;

  insert into public.race_recovery_actions(
    event_id, player_id, teacher_id, reason
  ) values (
    p.event_id,
    p.id,
    auth.uid(),
    coalesce(nullif(trim(p_reason), ''), 'Pemulihan disetujui guru')
  );

  update public.race_players
  set
    disqualified = false,
    status = 'playing',
    disqualification_reason = null,
    current_question_started_at = clock_timestamp(),
    strategy_question_started_at =
      case when strategy_question_id is not null then clock_timestamp() else null end
  where id = p.id
  returning * into p;

  return to_jsonb(p) - 'session_token_hash';
end;
$$;

revoke all on function public.teacher_recover_player(uuid, text) from public;
grant execute on function public.teacher_recover_player(uuid, text) to authenticated;

commit;
