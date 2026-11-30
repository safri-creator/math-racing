-- MATH RACING V2 OPERATIONAL RPCS
-- Student ownership for accounts provisioned by a teacher.
alter table public.profiles
  add column if not exists created_by uuid references auth.users(id) on delete set null;
create index if not exists profiles_created_by_idx on public.profiles(created_by);

drop policy if exists "profile scoped read" on public.profiles;
create policy "profile scoped read" on public.profiles
for select to authenticated
using(
  id=(select auth.uid())
  or (select public.current_app_role())='super_admin'
  or (
    (select public.current_app_role())='teacher'
    and (
      created_by=(select auth.uid())
      or (school_id is not null and school_id=(select p.school_id from public.profiles p where p.id=(select auth.uid())))
      or (school_name is not null and school_name=(select p.school_name from public.profiles p where p.id=(select auth.uid())))
      or exists(select 1 from public.class_members cm join public.classes cl on cl.id=cm.class_id
        where cm.student_id=profiles.id and cl.homeroom_teacher_id=(select auth.uid()))
    )
  )
);

-- Anti-cheat reports are bound to the currently active hashed device session.
create or replace function public.report_v2_activity(
  p_participant_id uuid,
  p_session_token text,
  p_event_type text,
  p_details jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  v_recent integer;
  v_severity text;
begin
  if v_uid is null or coalesce(length(p_session_token),0)<32 then raise exception 'Sesi tidak valid'; end if;
  if p_event_type not in ('visibility_hidden','window_blur','copy_attempt','paste_attempt','page_hidden','fullscreen_exit') then
    raise exception 'Jenis aktivitas tidak dikenal';
  end if;
  select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  if not exists(select 1 from public.race_sessions rs where rs.participant_id=p.id and rs.revoked_at is null
    and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')) then
    raise exception 'Sesi balapan tidak sah';
  end if;
  select * into c from public.competitions where id=p.competition_id;
  select count(*) into v_recent from public.anti_cheat_logs
    where participant_id=p.id and created_at>now()-interval '1 minute';
  if v_recent>=30 then return jsonb_build_object('logged',false,'reason','rate_limited'); end if;
  v_severity:=case when p_event_type in ('fullscreen_exit','page_hidden') then 'warning' else 'info' end;
  insert into public.anti_cheat_logs(competition_id,participant_id,event_type,severity,details)
  values(c.id,p.id,p_event_type,v_severity,coalesce(p_details,'{}'::jsonb));
  insert into public.activity_logs(actor_id,event_id,action,details)
  values(v_uid,c.event_id,'anti_cheat_signal',jsonb_build_object('event_type',p_event_type,'severity',v_severity));
  update public.race_sessions set last_seen_at=now() where participant_id=p.id and revoked_at is null;
  return jsonb_build_object('logged',true,'severity',v_severity);
end;
$$;
revoke all on function public.report_v2_activity(uuid,text,text,jsonb) from public,anon;
grant execute on function public.report_v2_activity(uuid,text,text,jsonb) to authenticated;

-- Issue certificates only after a teacher locks final results.
create or replace function public.issue_v2_certificates(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare
  c public.competitions;
  e public.events;
  v_uid uuid:=auth.uid();
  p record;
  v_kind text;
  v_number text;
  v_qr text;
  v_issued integer:=0;
begin
  if v_uid is null then raise exception 'Login diperlukan'; end if;
  select * into c from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
  select * into e from public.events where id=c.event_id;
  if e.teacher_id<>v_uid and (select public.current_app_role())<>'super_admin' then raise exception 'Tidak memiliki akses'; end if;
  if c.result_locked_at is null then raise exception 'Sahkan dan kunci hasil sebelum menerbitkan sertifikat'; end if;
  for p in
    select cp.id as participant_id,cp.display_name,s.final_rank
    from public.competition_participants cp
    left join public.scores s on s.participant_id=cp.id
    where cp.competition_id=c.id and cp.status<>'disqualified'
      and not exists(select 1 from public.certificates cert where cert.participant_id=cp.id)
  loop
    v_kind:=case p.final_rank when 1 then 'champion_1' when 2 then 'champion_2' when 3 then 'champion_3' else 'participant' end;
    v_number:='MR-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(encode(gen_random_bytes(8),'hex'),1,10));
    v_qr:=encode(gen_random_bytes(32),'hex');
    insert into public.certificates(participant_id,certificate_no,kind,qr_payload,issued_by)
    values(p.participant_id,v_number,v_kind,v_qr,v_uid);
    v_issued:=v_issued+1;
  end loop;
  return jsonb_build_object('issued',v_issued,'competition_id',c.id);
end;
$$;
revoke all on function public.issue_v2_certificates(uuid) from public,anon;
grant execute on function public.issue_v2_certificates(uuid) to authenticated;

-- Public QR verification returns only certificate-safe display information.
create or replace function public.verify_v2_certificate(p_qr_payload text)
returns jsonb
language plpgsql
stable
security definer
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare v_result jsonb;
begin
  select jsonb_build_object(
    'valid',true,
    'certificate_no',cert.certificate_no,
    'student_name',prof.full_name,
    'event_title',ev.title,
    'kind',cert.kind,
    'rank',sc.final_rank,
    'issued_at',cert.issued_at
  ) into v_result
  from public.certificates cert
  join public.competition_participants cp on cp.id=cert.participant_id
  join public.profiles prof on prof.id=cp.student_id
  join public.competitions comp on comp.id=cp.competition_id
  join public.events ev on ev.id=comp.event_id
  left join public.scores sc on sc.participant_id=cp.id
  where cert.qr_payload=p_qr_payload and comp.result_locked_at is not null
  limit 1;
  return coalesce(v_result,jsonb_build_object('valid',false));
end;
$$;
revoke all on function public.verify_v2_certificate(text) from public;
grant execute on function public.verify_v2_certificate(text) to anon,authenticated;
