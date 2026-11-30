-- READ-ONLY MATH RACING V2 DIAGNOSTIC
-- Run after all V2 migrations. This script does not modify data or schema.

select expected.table_name,
       case when c.oid is null then 'MISSING'
            when c.relrowsecurity then 'OK · RLS ON'
            else 'NOT ENABLED' end as status
from (values
 ('profiles'),('schools'),('classes'),('class_members'),('questions'),
 ('events'),('event_questions'),('competitions'),('competition_participants'),
 ('answers'),('scores'),('race_sessions'),('race_question_states'),('activity_logs'),('anti_cheat_logs'),
 ('certificates'),('certificate_templates'),('notifications'),('app_settings'),
 ('auth_login_attempts')
) as expected(table_name)
left join pg_class c on c.oid=to_regclass('public.'||expected.table_name)
order by expected.table_name;

select expected.signature,
       case when to_regprocedure(expected.signature) is null then 'MISSING' else 'OK' end as status
from (values
 ('public.current_app_role()'),
 ('public.current_app_school_id()'),
 ('public.current_app_school_name()'),
 ('public.create_v2_event(text,text,text,text,integer,jsonb,uuid)'),
 ('public.join_v2_competition(text)'),
 ('public.start_v2_competition(uuid)'),
 ('public.control_v2_competition(uuid,text)'),
 ('public.get_v2_question(uuid,text,text)'),
 ('public.submit_v2_answer(uuid,uuid,smallint,text,integer)'),
 ('public.get_v2_leaderboard(uuid)'),
 ('public.report_v2_activity(uuid,text,text,jsonb)'),
 ('public.review_v2_participant(uuid,text,text)'),
 ('public.lock_v2_results(uuid)'),
 ('public.issue_v2_certificates(uuid)'),
 ('public.verify_v2_certificate(text)'),
 ('public.import_v2_questions(uuid,jsonb)'),
 ('public.consume_v2_login_attempt(text)'),
 ('public.assert_v2_race_session(uuid,text)')
) as expected(signature)
order by expected.signature;

select expected.table_name,expected.column_name,
       case when a.attname is null then 'MISSING' else 'OK' end as status
from (values
 ('profiles','nis'),('profiles','school_name'),('profiles','created_by'),
 ('events','class_id'),('events','question_count'),('events','duration_minutes'),
 ('competitions','paused_at'),('competitions','result_locked_at'),
 ('competition_participants','current_question_id'),
 ('competition_participants','question_deadline_at'),
 ('competition_participants','answered_question_count'),
 ('answers','timed_out'),('race_sessions','session_token_hash'),('race_question_states','shuffled_choices'),('race_question_states','correct_shuffled_index'),
 ('certificates','qr_payload')
) as expected(table_name,column_name)
left join pg_attribute a on a.attrelid=to_regclass('public.'||expected.table_name)
 and a.attname=expected.column_name and a.attnum>0 and not a.attisdropped
order by expected.table_name,expected.column_name;

select tablename,policyname,cmd,roles
from pg_policies
where schemaname='public'
  and tablename in ('profiles','events','competition_participants','answers','scores','certificates','class_members')
order by tablename,policyname;
