-- MATH RACING V2 SERVER AUTHORITATIVE COMPETITION RPC
create or replace function public.join_v2_competition(p_event_code text)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,extensions,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_role text;
  e public.events;
  c public.competitions;
  p public.competition_participants;
begin
  if v_uid is null then raise exception 'Login siswa diperlukan'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role<>'student' then raise exception 'Hanya akun siswa yang dapat bergabung'; end if;
  select * into e from public.events where code=upper(trim(p_event_code));
  if not found then raise exception 'Kode event tidak ditemukan'; end if;
  if e.status not in ('waiting','scheduled','active') then raise exception 'Event tidak menerima peserta'; end if;
  select * into c from public.competitions where event_id=e.id and status in ('waiting','active') order by created_at desc limit 1;
  if not found then
    insert into public.competitions(event_id,title,status) values(e.id,e.title,'waiting') returning * into c;
  end if;
  select * into p from public.competition_participants where competition_id=c.id and student_id=v_uid for update;
  if not found then
    insert into public.competition_participants(competition_id,student_id,display_name,status)
    select c.id,v_uid,coalesce(nullif(full_name,''),email),'playing'
    from public.profiles where id=v_uid returning * into p;
  else
    if p.status='disqualified' then raise exception 'Akun ini didiskualifikasi dari kompetisi'; end if;
    if p.status='finished' then raise exception 'Kompetisi sudah diselesaikan oleh akun ini'; end if;
    update public.competition_participants set status='playing' where id=p.id returning * into p;
  end if;
  return jsonb_build_object('event_id',e.id,'competition_id',c.id,'participant_id',p.id,'resumed',p.joined_at<now()-interval '3 seconds','event_status',e.status,'competition_status',c.status);
end;
$$;
revoke all on function public.join_v2_competition(text) from public,anon;
grant execute on function public.join_v2_competition(text) to authenticated;

create or replace function public.get_v2_question(p_participant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  q public.questions;
  v_answered integer;
begin
  select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  select * into c from public.competitions where id=p.competition_id;
  if not found or c.status<>'active' or p.status<>'playing' then raise exception 'Kompetisi belum aktif'; end if;
  if c.started_at is null or now()>c.started_at + make_interval(mins => (select duration_minutes from public.events where id=c.event_id)) then
    update public.competition_participants set status='finished',finished_at=coalesce(finished_at,now()) where id=p.id;
    return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
  end if;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  select q.* into q
  from public.event_questions eq join public.questions q on q.id=eq.question_id
  where eq.event_id=c.event_id
    and not exists(select 1 from public.answers a where a.participant_id=p.id and a.question_id=q.id)
  order by eq.position
  limit 1;
  if not found then
    update public.competition_participants set status='finished',finished_at=now(),progress=100 where id=p.id;
    return jsonb_build_object('finished',true);
  end if;
  return jsonb_build_object(
    'finished',false,
    'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',q.choices,'category',q.category,'difficulty',q.difficulty,'points',q.points),
    'question_number',v_answered+1,
    'total_questions',(select count(*) from public.event_questions where event_id=c.event_id)
  );
end;
$$;
revoke all on function public.get_v2_question(uuid) from public,anon;
grant execute on function public.get_v2_question(uuid) to authenticated;

create or replace function public.submit_v2_answer(
  p_participant_id uuid,
  p_question_id uuid,
  p_selected_index smallint,
  p_elapsed_ms integer
) returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  p public.competition_participants;
  c public.competitions;
  q public.questions;
  eq public.event_questions;
  v_correct boolean;
  v_points integer;
  v_total integer;
  v_answered integer;
  v_remaining integer;
begin
  if p_selected_index not between 0 and 3 then raise exception 'Pilihan jawaban tidak valid'; end if;
  select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid for update;
  if not found then raise exception 'Peserta tidak ditemukan'; end if;
  if p.status<>'playing' then raise exception 'Peserta tidak sedang bermain'; end if;
  select * into c from public.competitions where id=p.competition_id for update;
  if c.status<>'active' then raise exception 'Kompetisi tidak aktif'; end if;
  select q.* into q from public.questions q join public.event_questions x on x.question_id=q.id
  where q.id=p_question_id and x.event_id=c.event_id;
  if not found then raise exception 'Soal bukan bagian dari kompetisi ini'; end if;
  if exists(select 1 from public.answers where participant_id=p.id and question_id=q.id) then raise exception 'Jawaban untuk soal ini sudah tercatat'; end if;
  select * into eq from public.event_questions where event_id=c.event_id and question_id=q.id;
  v_correct:=(p_selected_index=q.correct_index);
  v_points:=case when v_correct then coalesce(eq.points,q.points,10) else 0 end;
  insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded)
  values(c.id,p.id,q.id,p_selected_index,v_correct,greatest(0,least(coalesce(p_elapsed_ms,0),3600000)),v_points);
  update public.competition_participants
  set score=score+v_points,
      correct_count=correct_count+case when v_correct then 1 else 0 end,
      wrong_count=wrong_count+case when v_correct then 0 else 1 end
  where id=p.id returning * into p;
  select count(*) into v_total from public.event_questions where event_id=c.event_id;
  select count(*) into v_answered from public.answers where participant_id=p.id;
  v_remaining:=greatest(0,v_total-v_answered);
  update public.competition_participants
  set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
      status=case when v_remaining=0 then 'finished' else status end,
      finished_at=case when v_remaining=0 then now() else finished_at end
  where id=p.id returning * into p;
  insert into public.scores(competition_id,participant_id,total_points)
  values(c.id,p.id,p.score)
  on conflict(participant_id) do update set total_points=excluded.total_points;
  return jsonb_build_object('correct',v_correct,'points_awarded',v_points,'score',p.score,
    'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,
    'finished',p.status='finished','remaining',v_remaining);
end;
$$;
revoke all on function public.submit_v2_answer(uuid,uuid,smallint,integer) from public,anon;
grant execute on function public.submit_v2_answer(uuid,uuid,smallint,integer) to authenticated;

create or replace function public.start_v2_competition(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
 c public.competitions;
 e public.events;
 v_uid uuid:=auth.uid();
 v_count integer;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if c.status<>'waiting' then raise exception 'Kompetisi harus dalam status menunggu'; end if;
 select count(*) into v_count from public.event_questions where event_id=e.id;
 if v_count=0 then raise exception 'Tambahkan soal terlebih dahulu'; end if;
 update public.competitions set status='active',started_at=now() where id=c.id returning * into c;
 update public.events set status='active',starts_at=coalesce(starts_at,now()) where id=e.id;
 return jsonb_build_object('competition_id',c.id,'status',c.status,'started_at',c.started_at,'duration_minutes',e.duration_minutes);
end;
$$;
revoke all on function public.start_v2_competition(uuid) from public,anon;
grant execute on function public.start_v2_competition(uuid) to authenticated;

-- Pause/resume and safely finish a V2 competition.
create or replace function public.control_v2_competition(p_competition_id uuid,p_action text)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare c public.competitions;e public.events;v_uid uuid:=auth.uid();
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if p_action='pause' and c.status='active' then
   update public.competitions set status='paused' where id=c.id returning * into c;
 elsif p_action='resume' and c.status='paused' then
   update public.competitions set status='active' where id=c.id returning * into c;
 elsif p_action='finish' and c.status in ('active','paused','waiting') then
   update public.competitions set status='finished',finished_at=now() where id=c.id returning * into c;
   update public.competition_participants set status=case when status='disqualified' then status else 'finished' end,finished_at=coalesce(finished_at,now()) where competition_id=c.id and status in ('playing','waiting','disconnected');
   update public.events set status='finished',ends_at=now() where id=e.id;
 else raise exception 'Perubahan status tidak diizinkan'; end if;
 return jsonb_build_object('competition_id',c.id,'status',c.status);
end;
$$;
revoke all on function public.control_v2_competition(uuid,text) from public,anon;
grant execute on function public.control_v2_competition(uuid,text) to authenticated;

create or replace function public.review_v2_participant(p_participant_id uuid,p_action text,p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare p public.competition_participants;c public.competitions;e public.events;v_uid uuid:=auth.uid();
begin
 select * into p from public.competition_participants where id=p_participant_id for update;
 if not found then raise exception 'Peserta tidak ditemukan'; end if;
 select * into c from public.competitions where id=p.competition_id;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if p_action='disqualify' and p.status in ('playing','waiting','disconnected') then
   update public.competition_participants set status='disqualified' where id=p.id returning * into p;
 elsif p_action='restore' and p.status='disqualified' then
   update public.competition_participants set status='playing' where id=p.id returning * into p;
 else raise exception 'Tindakan peserta tidak diizinkan'; end if;
 insert into public.anti_cheat_logs(competition_id,participant_id,event_type,severity,details,reviewed_by,reviewed_at)
 values(c.id,p.id,'teacher_'||p_action,'warning',jsonb_build_object('reason',coalesce(p_reason,'')),v_uid,now());
 return jsonb_build_object('participant_id',p.id,'status',p.status);
end;
$$;
revoke all on function public.review_v2_participant(uuid,text,text) from public,anon;
grant execute on function public.review_v2_participant(uuid,text,text) to authenticated;

-- Lock final ranking after the teacher certifies the competition result.
create or replace function public.lock_v2_results(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare c public.competitions;e public.events;v_uid uuid:=auth.uid();v_rank integer:=0;r record;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found or c.status<>'finished' then raise exception 'Kompetisi harus selesai sebelum hasil dikunci'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 for r in select id,score,correct_count from public.competition_participants where competition_id=c.id and status<>'disqualified' order by score desc,correct_count desc,finished_at asc nulls last,joined_at asc loop
   v_rank:=v_rank+1;
   insert into public.scores(competition_id,participant_id,total_points,tie_break_ms,final_rank,locked_at)
   values(c.id,r.id,r.score,0,v_rank,now())
   on conflict(participant_id) do update set total_points=excluded.total_points,final_rank=excluded.final_rank,locked_at=now();
 end loop;
 update public.competitions set result_locked_at=now() where id=c.id;
 return jsonb_build_object('competition_id',c.id,'locked',true,'participants_ranked',v_rank);
end;
$$;
revoke all on function public.lock_v2_results(uuid) from public,anon;
grant execute on function public.lock_v2_results(uuid) to authenticated;

-- V2 leaderboard view hides disqualified participants by default.
create or replace view public.v2_competition_leaderboard
with (security_invoker=true)
as
select
  cp.competition_id,
  cp.id as participant_id,
  cp.student_id,
  cp.display_name,
  cp.score,
  cp.correct_count,
  cp.wrong_count,
  cp.progress,
  cp.status,
  s.final_rank,
  s.locked_at
from public.competition_participants cp
left join public.scores s on s.participant_id=cp.id
where cp.status<>'disqualified';

grant select on public.v2_competition_leaderboard to authenticated;
