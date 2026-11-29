-- MATH RACING V2: safe event pause/resume controls.
-- Apply AFTER schema.sql, anti_cheat.sql, locked_exam.sql and v2_additive_migration.sql.
-- Additive only: no existing rows/tables are dropped or rewritten.
begin;

alter table public.racing_events
  add column if not exists pause_started_at timestamptz,
  add column if not exists total_paused_seconds integer not null default 0;

create table if not exists public.race_event_audit (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.racing_events(id) on delete cascade,
  teacher_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('paused','resumed')),
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.race_event_audit enable row level security;
drop policy if exists race_event_audit_teacher_read on public.race_event_audit;
create policy race_event_audit_teacher_read on public.race_event_audit
  for select to authenticated
  using (exists (
    select 1 from public.racing_events e
    where e.id = race_event_audit.event_id and e.teacher_id = auth.uid()
  ));
revoke all on public.race_event_audit from anon, authenticated;
grant select on public.race_event_audit to authenticated;

create or replace function public.teacher_pause_race(p_event_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare e public.racing_events;
begin
  if auth.uid() is null then raise exception 'Guru harus login'; end if;
  select * into e from public.racing_events
    where id = p_event_id and teacher_id = auth.uid()
    for update;
  if not found then raise exception 'Event tidak ditemukan atau bukan milik guru ini'; end if;
  if e.status <> 'active' then raise exception 'Hanya event yang sedang berjalan dapat dijeda'; end if;
  if e.pause_started_at is not null then raise exception 'Event sudah dalam keadaan jeda'; end if;

  update public.racing_events
    set pause_started_at = now()
    where id = p_event_id
    returning * into e;

  insert into public.race_event_audit(event_id, teacher_id, action, reason)
    values (p_event_id, auth.uid(), 'paused', coalesce(trim(p_reason), ''));

  return jsonb_build_object('event_id', e.id, 'paused', true, 'pause_started_at', e.pause_started_at);
end;
$$;

create or replace function public.teacher_resume_race(p_event_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare e public.racing_events; v_pause_seconds integer;
begin
  if auth.uid() is null then raise exception 'Guru harus login'; end if;
  select * into e from public.racing_events
    where id = p_event_id and teacher_id = auth.uid()
    for update;
  if not found then raise exception 'Event tidak ditemukan atau bukan milik guru ini'; end if;
  if e.status <> 'active' then raise exception 'Event tidak sedang berjalan'; end if;
  if e.pause_started_at is null then raise exception 'Event tidak sedang dijeda'; end if;

  v_pause_seconds := greatest(0, floor(extract(epoch from (now() - e.pause_started_at)))::integer);

  -- Preserve each active participant's remaining question time.
  update public.race_players
    set current_question_started_at = current_question_started_at + make_interval(secs => v_pause_seconds)
    where event_id = p_event_id and status = 'playing'
      and current_question_started_at is not null;

  update public.racing_events
    set total_paused_seconds = total_paused_seconds + v_pause_seconds,
        pause_started_at = null
    where id = p_event_id
    returning * into e;

  insert into public.race_event_audit(event_id, teacher_id, action, reason)
    values (p_event_id, auth.uid(), 'resumed', coalesce(trim(p_reason), ''));

  return jsonb_build_object('event_id', e.id, 'paused', false,
    'total_paused_seconds', e.total_paused_seconds, 'pause_duration_seconds', v_pause_seconds);
end;
$$;

-- Defense in depth: existing answer RPCs cannot insert answers while the event is paused.
create or replace function public.guard_race_answer_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_event_id uuid; v_status text; v_paused_at timestamptz; v_player_status text; v_disqualified boolean;
begin
  select p.event_id, p.status, coalesce(p.disqualified,false)
    into v_event_id, v_player_status, v_disqualified
    from public.race_players p where p.id = new.player_id;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  if v_player_status <> 'playing' or v_disqualified then
    raise exception 'Peserta tidak diizinkan mengirim jawaban';
  end if;
  select e.status, e.pause_started_at into v_status, v_paused_at
    from public.racing_events e where e.id = v_event_id;
  if v_status <> 'active' then raise exception 'Event tidak sedang menerima jawaban'; end if;
  if v_paused_at is not null then raise exception 'Balapan sedang dijeda oleh guru'; end if;
  return new;
end;
$$;

drop trigger if exists race_answers_pause_guard on public.race_answers;
create trigger race_answers_pause_guard
before insert on public.race_answers
for each row execute function public.guard_race_answer_insert();

revoke all on function public.teacher_pause_race(uuid,text) from public;
revoke all on function public.teacher_resume_race(uuid,text) from public;
grant execute on function public.teacher_pause_race(uuid,text) to authenticated;
grant execute on function public.teacher_resume_race(uuid,text) to authenticated;

commit;
