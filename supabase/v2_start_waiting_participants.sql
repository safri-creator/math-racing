-- MATH RACING V2: activate students who joined before the teacher starts the race.
-- Applied to staging after v2_session_token_security.sql.

create or replace function public.start_v2_competition(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  c public.competitions;
  e public.events;
  v_uid uuid:=auth.uid();
  v_count integer;
  v_activated integer;
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select * into c from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
  select * into e from public.events where id=c.event_id for update;
  if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then
    raise exception 'Tidak memiliki akses';
  end if;
  if c.status<>'waiting' then raise exception 'Kompetisi harus dalam status menunggu'; end if;
  select count(*) into v_count from public.event_questions where event_id=e.id;
  if v_count=0 then raise exception 'Tambahkan soal terlebih dahulu'; end if;
  update public.competitions set status='active',started_at=now() where id=c.id returning * into c;
  update public.events set status='active',starts_at=coalesce(starts_at,now()) where id=e.id;
  -- Participants who joined before START are waiting; activate them atomically.
  update public.competition_participants set status='playing'
  where competition_id=c.id and status='waiting';
  get diagnostics v_activated = row_count;
  return jsonb_build_object('competition_id',c.id,'status',c.status,'started_at',c.started_at,
    'duration_minutes',e.duration_minutes,'activated_participants',v_activated);
end;
$$;
revoke all on function public.start_v2_competition(uuid) from public,anon;
grant execute on function public.start_v2_competition(uuid) to authenticated;
