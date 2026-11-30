-- Private per-player shuffled option state. The answer key stays server-side.
create table if not exists public.race_question_states(
  participant_id uuid primary key references public.competition_participants(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  shuffled_choices jsonb not null check(jsonb_typeof(shuffled_choices)='array' and jsonb_array_length(shuffled_choices)=4),
  correct_shuffled_index smallint not null check(correct_shuffled_index between 0 and 3),
  created_at timestamptz not null default now()
);
alter table public.race_question_states enable row level security;
revoke all on public.race_question_states from public,anon,authenticated;
-- Correct participant start state and pause/resume clock accounting.
alter table public.competitions
  add column if not exists paused_at timestamptz,
  add column if not exists paused_total_seconds integer not null default 0;

create or replace function public.start_v2_competition(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare c public.competitions;e public.events;v_uid uuid:=auth.uid();v_count integer;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if c.status<>'waiting' then raise exception 'Kompetisi harus dalam status menunggu'; end if;
 select count(*) into v_count from public.event_questions where event_id=e.id;
 if v_count=0 then raise exception 'Tambahkan soal terlebih dahulu'; end if;
 update public.competitions set status='active',started_at=now(),paused_at=null,paused_total_seconds=0
 where id=c.id returning * into c;
 update public.events set status='active',starts_at=coalesce(starts_at,now()) where id=e.id;
 update public.competition_participants set status='playing'
 where competition_id=c.id and status='waiting';
 insert into public.activity_logs(actor_id,event_id,action,details)
 values(v_uid,e.id,'competition_started',jsonb_build_object('competition_id',c.id));
 return jsonb_build_object('competition_id',c.id,'status',c.status,'started_at',c.started_at,'duration_minutes',e.duration_minutes);
end;
$$;
revoke all on function public.start_v2_competition(uuid) from public,anon;
grant execute on function public.start_v2_competition(uuid) to authenticated;

create or replace function public.control_v2_competition(p_competition_id uuid,p_action text)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare c public.competitions;e public.events;v_uid uuid:=auth.uid();v_pause_seconds integer;
begin
 select * into c from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Kompetisi tidak ditemukan'; end if;
 select * into e from public.events where id=c.event_id;
 if e.teacher_id<>v_uid and not exists(select 1 from public.profiles where id=v_uid and role='super_admin') then raise exception 'Tidak memiliki akses'; end if;
 if p_action='pause' and c.status='active' then
   update public.competitions set status='paused',paused_at=now() where id=c.id returning * into c;
   update public.events set status='paused' where id=e.id;
 elsif p_action='resume' and c.status='paused' and c.paused_at is not null then
   v_pause_seconds:=greatest(0,ceil(extract(epoch from (now()-c.paused_at)))::integer);
   update public.competitions set status='active',paused_total_seconds=paused_total_seconds+v_pause_seconds,paused_at=null where id=c.id returning * into c;
   update public.competition_participants set question_deadline_at=question_deadline_at+make_interval(secs=>v_pause_seconds)
   where competition_id=c.id and question_deadline_at is not null;
   update public.events set status='active' where id=e.id;
 elsif p_action='finish' and c.status in ('active','paused','waiting') then
   update public.competitions set status='finished',finished_at=now(),paused_at=null where id=c.id returning * into c;
   update public.competition_participants set status=case when status='disqualified' then status else 'finished' end,finished_at=coalesce(finished_at,now()) where competition_id=c.id and status in ('playing','waiting','disconnected');
   update public.events set status='finished',ends_at=now() where id=e.id;
 else raise exception 'Perubahan status tidak diizinkan'; end if;
 insert into public.activity_logs(actor_id,event_id,action,details)
 values(v_uid,e.id,'competition_'||p_action,jsonb_build_object('competition_id',c.id));
 return jsonb_build_object('competition_id',c.id,'status',c.status,'paused_total_seconds',c.paused_total_seconds);
end;
$$;
revoke all on function public.control_v2_competition(uuid,text) from public,anon;
grant execute on function public.control_v2_competition(uuid,text) to authenticated;

create or replace function public.get_v2_question(
  p_participant_id uuid,p_session_token text,p_difficulty text default null
) returns jsonb
language plpgsql security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare v_uid uuid:=auth.uid();p public.competition_participants;c public.competitions;e public.events;q public.questions;
 v_total integer;v_answered integer;v_level_answered integer;v_level_quota integer;v_seconds integer;v_now timestamptz:=clock_timestamp();v_shuffled jsonb;v_correct_shuffled smallint;
begin
 if v_uid is null or coalesce(length(p_session_token),0)<32 then raise exception 'Sesi tidak valid'; end if;
 if p_difficulty is not null and p_difficulty not in ('turbo','atraksi','kecepatan') then raise exception 'Kategori soal tidak valid'; end if;
 select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid for update;
 if not found then raise exception 'Peserta tidak ditemukan'; end if;
 if not exists(select 1 from public.race_sessions rs where rs.participant_id=p.id and rs.revoked_at is null and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')) then raise exception 'Sesi balapan tidak sah atau sudah digantikan perangkat lain'; end if;
 update public.race_sessions set last_seen_at=v_now where participant_id=p.id and revoked_at is null;
 select * into c from public.competitions where id=p.competition_id;
 select * into e from public.events where id=c.event_id;
 if c.status='paused' then return jsonb_build_object('finished',false,'paused',true,'message','Kompetisi sedang dijeda oleh guru.'); end if;
 if c.status<>'active' or p.status<>'playing' then raise exception 'Kompetisi belum aktif'; end if;
 if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes)+make_interval(secs=>coalesce(c.paused_total_seconds,0)) then
   update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now) where id=p.id;
   return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
 end if;
 if p.current_question_id is not null and p.question_deadline_at is not null and v_now>p.question_deadline_at
    and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
   insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
   values(c.id,p.id,p.current_question_id,null,false,greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true)
   on conflict do nothing;
   update public.competition_participants set wrong_count=wrong_count+1,answered_question_count=answered_question_count+1,
     current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id returning * into p;
 end if;
 if p.current_question_id is not null
   and not exists(select 1 from public.answers where participant_id=p.id and question_id=p.current_question_id) then
   select * into q from public.questions where id=p.current_question_id;
   select shuffled_choices,correct_shuffled_index into v_shuffled,v_correct_shuffled
   from public.race_question_states where participant_id=p.id and question_id=q.id;
   if not found then
     select jsonb_agg(x.value order by random()) into v_shuffled from jsonb_array_elements(q.choices) as x(value);
     select (x.ordinality-1)::smallint into v_correct_shuffled
     from jsonb_array_elements(v_shuffled) with ordinality as x(value,ordinality)
     where x.value=(q.choices->q.correct_index);
     insert into public.race_question_states(participant_id,question_id,shuffled_choices,correct_shuffled_index)
     values(p.id,q.id,v_shuffled,v_correct_shuffled)
     on conflict(participant_id) do update set question_id=excluded.question_id,
       shuffled_choices=excluded.shuffled_choices,correct_shuffled_index=excluded.correct_shuffled_index;
   end if;
   return jsonb_build_object('finished',false,'available',true,'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',v_shuffled,'category',q.category,'difficulty',q.difficulty,'points',q.points),
     'time_left_seconds',greatest(0,ceil(extract(epoch from (p.question_deadline_at-v_now)))::integer),'question_number',p.answered_question_count+1);
 end if;
 select count(*) into v_total from public.event_questions where event_id=e.id;
 select count(*) into v_answered from public.answers where participant_id=p.id;
 if v_answered>=v_total then update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now),progress=100 where id=p.id;return jsonb_build_object('finished',true);end if;
 if p_difficulty is not null then
   select count(*) into v_level_answered from public.answers a join public.questions qq on qq.id=a.question_id where a.participant_id=p.id and qq.difficulty=p_difficulty;
   v_level_quota:=coalesce((e.config->>(p_difficulty||'_quota'))::integer,0);
   if v_level_answered>=v_level_quota then return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,'message','Kuota kategori ini sudah habis. Pilih tingkat lain.');end if;
 end if;
 select qr.* into q from public.event_questions eq join public.questions qr on qr.id=eq.question_id
 where eq.event_id=e.id and (p_difficulty is null or qr.difficulty=p_difficulty)
 and not exists(select 1 from public.answers a where a.participant_id=p.id and a.question_id=qr.id)
 order by random() limit 1;
 if not found then return jsonb_build_object('finished',false,'available',false,'remaining',v_total-v_answered,'message','Tidak ada soal tersisa pada tingkat ini. Pilih tingkat lain.');end if;
 v_seconds:=greatest(10,coalesce(nullif((e.config->>(q.difficulty||'_time_limit_seconds'))::integer,0),case q.difficulty when 'turbo' then 30 when 'atraksi' then 45 else 60 end));
 select jsonb_agg(x.value order by random()) into v_shuffled from jsonb_array_elements(q.choices) as x(value);
 select (x.ordinality-1)::smallint into v_correct_shuffled
 from jsonb_array_elements(v_shuffled) with ordinality as x(value,ordinality)
 where x.value=(q.choices->q.correct_index);
 insert into public.race_question_states(participant_id,question_id,shuffled_choices,correct_shuffled_index)
 values(p.id,q.id,v_shuffled,v_correct_shuffled)
 on conflict(participant_id) do update set question_id=excluded.question_id,
   shuffled_choices=excluded.shuffled_choices,correct_shuffled_index=excluded.correct_shuffled_index;
 update public.competition_participants set current_question_id=q.id,question_started_at=v_now,question_deadline_at=v_now+make_interval(secs=>v_seconds) where id=p.id;
 return jsonb_build_object('finished',false,'available',true,'question',jsonb_build_object('id',q.id,'prompt',q.prompt,'prompt_image',q.prompt_image,'choices',v_shuffled,'category',q.category,'difficulty',q.difficulty,'points',q.points),'time_left_seconds',v_seconds,'question_number',v_answered+1,'total_questions',v_total);
end;
$$;
revoke all on function public.get_v2_question(uuid,text,text) from public,anon;
grant execute on function public.get_v2_question(uuid,text,text) to authenticated;

create or replace function public.submit_v2_answer(
 p_participant_id uuid,p_question_id uuid,p_selected_index smallint,p_session_token text,p_elapsed_ms integer default null
) returns jsonb
language plpgsql security definer
set search_path=pg_catalog,public,auth,extensions,pg_temp
as $$
declare v_uid uuid:=auth.uid();p public.competition_participants;c public.competitions;e public.events;q public.questions;eq public.event_questions;
 v_correct boolean;v_correct_shuffled smallint;v_points integer;v_total integer;v_answered integer;v_remaining integer;v_elapsed integer;v_now timestamptz:=clock_timestamp();
begin
 if v_uid is null or coalesce(length(p_session_token),0)<32 then raise exception 'Sesi tidak valid';end if;
 if p_selected_index not between 0 and 3 then raise exception 'Pilihan jawaban tidak valid';end if;
 select * into p from public.competition_participants where id=p_participant_id and student_id=v_uid for update;
 if not found then raise exception 'Peserta tidak ditemukan';end if;
 if not exists(select 1 from public.race_sessions rs where rs.participant_id=p.id and rs.revoked_at is null and rs.session_token_hash=encode(digest(p_session_token,'sha256'),'hex')) then raise exception 'Sesi balapan tidak sah atau sudah digantikan perangkat lain';end if;
 if p.status<>'playing' then raise exception 'Peserta tidak sedang bermain';end if;
 select * into c from public.competitions where id=p.competition_id for update;
 select * into e from public.events where id=c.event_id;
 if c.status='paused' then raise exception 'Kompetisi sedang dijeda';end if;
 if c.status<>'active' then raise exception 'Kompetisi tidak aktif';end if;
 if c.started_at is null or v_now>c.started_at+make_interval(mins=>e.duration_minutes)+make_interval(secs=>coalesce(c.paused_total_seconds,0)) then
   update public.competition_participants set status='finished',finished_at=coalesce(finished_at,v_now) where id=p.id;
   return jsonb_build_object('finished',true,'reason','Waktu kompetisi berakhir');
 end if;
 if p.current_question_id is distinct from p_question_id or p.question_deadline_at is null then raise exception 'Soal ini bukan soal aktif untuk peserta';end if;
 if exists(select 1 from public.answers where participant_id=p.id and question_id=p_question_id) then raise exception 'Jawaban untuk soal ini sudah tercatat';end if;
 if v_now>p.question_deadline_at then
   insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded,timed_out)
   values(c.id,p.id,p_question_id,null,false,greatest(0,round(extract(epoch from (p.question_deadline_at-p.question_started_at))*1000)::integer),0,true)
   on conflict do nothing;
   update public.competition_participants set wrong_count=wrong_count+1,answered_question_count=answered_question_count+1,current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id returning * into p;
   delete from public.race_question_states where participant_id=p.id and question_id=p_question_id;
   select count(*) into v_total from public.event_questions where event_id=c.event_id;
   select count(*) into v_answered from public.answers where participant_id=p.id;v_remaining:=greatest(0,v_total-v_answered);
   update public.competition_participants set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,status=case when v_remaining=0 then 'finished' else status end,finished_at=case when v_remaining=0 then v_now else finished_at end where id=p.id returning * into p;
   return jsonb_build_object('correct',false,'timed_out',true,'score',p.score,'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,'finished',p.status='finished','remaining',v_remaining,'message','Waktu menjawab habis');
 end if;
 select qr.* into q from public.questions qr join public.event_questions eqr on eqr.question_id=qr.id where qr.id=p_question_id and eqr.event_id=c.event_id;
 if not found then raise exception 'Soal bukan bagian dari kompetisi ini';end if;
 select * into eq from public.event_questions where event_id=c.event_id and question_id=q.id;
 select correct_shuffled_index into v_correct_shuffled
 from public.race_question_states where participant_id=p.id and question_id=q.id for update;
 if not found then raise exception 'Urutan pilihan jawaban tidak ditemukan. Muat ulang soal.'; end if;
 v_correct:=p_selected_index=v_correct_shuffled;v_points:=case when v_correct then coalesce(eq.points,q.points,10) else 0 end;
 v_elapsed:=greatest(0,least(3600000,round(extract(epoch from (v_now-p.question_started_at))*1000)::integer));
 insert into public.answers(competition_id,participant_id,question_id,selected_index,is_correct,elapsed_ms,points_awarded)
 values(c.id,p.id,q.id,p_selected_index,v_correct,v_elapsed,v_points);
 delete from public.race_question_states where participant_id=p.id and question_id=q.id;
 update public.competition_participants set score=score+v_points,correct_count=correct_count+case when v_correct then 1 else 0 end,
 wrong_count=wrong_count+case when v_correct then 0 else 1 end,answered_question_count=answered_question_count+1,
 current_question_id=null,question_started_at=null,question_deadline_at=null where id=p.id returning * into p;
 select count(*) into v_total from public.event_questions where event_id=c.event_id;
 select count(*) into v_answered from public.answers where participant_id=p.id;v_remaining:=greatest(0,v_total-v_answered);
 update public.competition_participants set progress=case when v_total=0 then 0 else round(100.0*v_answered/v_total,2) end,
 status=case when v_remaining=0 then 'finished' else status end,finished_at=case when v_remaining=0 then v_now else finished_at end
 where id=p.id returning * into p;
 update public.race_sessions set last_seen_at=v_now where participant_id=p.id and revoked_at is null;
 insert into public.scores(competition_id,participant_id,total_points,tie_break_ms) values(c.id,p.id,p.score,v_elapsed)
 on conflict(participant_id) do update set total_points=excluded.total_points,tie_break_ms=public.scores.tie_break_ms+excluded.tie_break_ms;
 return jsonb_build_object('correct',v_correct,'points_awarded',v_points,'score',p.score,'correct_count',p.correct_count,'wrong_count',p.wrong_count,'progress',p.progress,'finished',p.status='finished','remaining',v_remaining,'elapsed_ms',v_elapsed);
end;
$$;
revoke all on function public.submit_v2_answer(uuid,uuid,smallint,text,integer) from public,anon;
grant execute on function public.submit_v2_answer(uuid,uuid,smallint,text,integer) to authenticated;
