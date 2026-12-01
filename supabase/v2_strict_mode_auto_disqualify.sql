-- MATH RACING: strict-mode automatic disqualification
-- Apply after the existing V2 session-token migrations.
-- Browser signals are evidence from this tab only; this cannot detect a second device.

create or replace function public.report_v2_activity(
  p_participant_id uuid,
  p_session_token text,
  p_event_type text,
  p_details jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $function$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  e public.events;
  v_recent integer;
  v_severity text;
  v_strict boolean:=false;
  v_require_fullscreen boolean:=false;
  v_disqualify boolean:=false;
  v_details jsonb;
begin
  if v_uid is null or coalesce(length(p_session_token),0)<32 then
    raise exception 'Sesi tidak valid';
  end if;

  if p_event_type not in (
    'visibility_hidden','window_blur','copy_attempt',
    'paste_attempt','page_hidden','fullscreen_exit'
  ) then
    raise exception 'Jenis aktivitas tidak dikenal';
  end if;

  select * into p
  from public.competition_participants
  where id=p_participant_id and student_id=v_uid
  for update;

  if not found then raise exception 'Peserta tidak ditemukan'; end if;

  if not exists(
    select 1 from public.race_sessions rs
    where rs.participant_id=p.id
      and rs.revoked_at is null
      and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')
  ) then
    raise exception 'Sesi balapan tidak sah';
  end if;

  select * into c from public.competitions where id=p.competition_id;
  select * into e from public.events where id=c.event_id;

  select count(*) into v_recent
  from public.anti_cheat_logs
  where participant_id=p.id and created_at>now()-interval '1 minute';

  if v_recent>=30 then
    return jsonb_build_object('logged',false,'reason','rate_limited');
  end if;

  v_strict:=coalesce((e.config->>'strict_mode')::boolean,false);
  v_require_fullscreen:=coalesce((e.config->>'require_fullscreen')::boolean,false);

  -- In strict mode, leaving the active tab, hiding the page, copying/pasting,
  -- or leaving required fullscreen automatically disqualifies the active rider.
  v_disqualify:=v_strict
    and c.status='active'
    and p.status='playing'
    and (
      p_event_type<>'fullscreen_exit'
      or v_require_fullscreen
    );

  v_severity:=case
    when v_disqualify then 'critical'
    when p_event_type in ('fullscreen_exit','page_hidden') then 'warning'
    else 'info'
  end;

  v_details:=case
    when jsonb_typeof(coalesce(p_details,'{}'::jsonb))='object'
      then coalesce(p_details,'{}'::jsonb)
    else '{}'::jsonb
  end || jsonb_build_object(
    'strict_mode',v_strict,
    'require_fullscreen',v_require_fullscreen,
    'auto_disqualified',v_disqualify
  );

  insert into public.anti_cheat_logs(
    competition_id,participant_id,event_type,severity,details
  ) values(c.id,p.id,p_event_type,v_severity,v_details);

  if v_disqualify then
    update public.competition_participants
    set status='disqualified',finished_at=coalesce(finished_at,now())
    where id=p.id and status='playing';

    -- Revoke the active gameplay token so no further answer can be submitted.
    update public.race_sessions
    set revoked_at=coalesce(revoked_at,now())
    where participant_id=p.id and revoked_at is null;

    insert into public.activity_logs(actor_id,event_id,action,details)
    values(
      v_uid,c.event_id,'anti_cheat_auto_disqualified',
      jsonb_build_object(
        'participant_id',p.id,
        'event_type',p_event_type,
        'reason','Strict mode violation'
      )
    );

    return jsonb_build_object(
      'logged',true,
      'severity',v_severity,
      'disqualified',true,
      'status','disqualified',
      'message','Pelanggaran mode ketat tercatat. Pembalap didiskualifikasi.'
    );
  end if;

  insert into public.activity_logs(actor_id,event_id,action,details)
  values(
    v_uid,c.event_id,'anti_cheat_signal',
    jsonb_build_object('event_type',p_event_type,'severity',v_severity)
  );

  update public.race_sessions
  set last_seen_at=now()
  where participant_id=p.id and revoked_at is null;

  return jsonb_build_object(
    'logged',true,
    'severity',v_severity,
    'disqualified',false,
    'status',p.status
  );
end;
$function$;

revoke all on function public.report_v2_activity(uuid,text,text,jsonb) from public,anon;
grant execute on function public.report_v2_activity(uuid,text,text,jsonb) to authenticated;
