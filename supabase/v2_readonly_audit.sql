-- MATH RACING V2: read-only database audit.
-- Safe to run in Supabase SQL Editor. This script does not change data or schema.

-- 1) Actual columns and defaults for all current and planned MATH RACING tables.
select c.table_name,c.column_name,c.data_type,c.is_nullable,c.column_default
from information_schema.columns c
where c.table_schema='public'
  and c.table_name in (
    'racing_events','race_players','race_questions','race_answers',
    'student_profiles','student_event_history','race_question_versions',
    'race_certificates','race_violations','race_event_audit'
  )
order by c.table_name,c.ordinal_position;

-- 2) Existing RPC signatures and full definitions. Important before replacing any RPC.
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as return_type,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and p.proname in (
    'join_race','get_race_questions','get_race_questions_teacher',
    'get_next_strategy_question','submit_strategy_answer',
    'submit_race_answer','get_my_race_player','report_race_violation',
    'teacher_start_race','teacher_stop_race','finish_race',
    'teacher_pause_race','teacher_resume_race','teacher_recover_player'
  )
order by p.proname,arguments;

-- 3) Policies and grants for current MATH RACING tables.
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies
where schemaname='public'
  and tablename in (
    'racing_events','race_players','race_questions','race_answers',
    'student_profiles','student_event_history','race_question_versions',
    'race_certificates','race_violations','race_event_audit'
  )
order by tablename,policyname;

-- 4) Triggers on core tables.
select event_object_table as table_name,trigger_name,event_manipulation,
       action_timing,action_statement
from information_schema.triggers
where trigger_schema='public'
  and event_object_table in ('racing_events','race_players','race_questions','race_answers')
order by event_object_table,trigger_name;

-- 5) Constraints and indexes (unique keys matter for existing participants and answers).
select tc.table_name,tc.constraint_name,tc.constraint_type,
       string_agg(kcu.column_name,', ' order by kcu.ordinal_position) as columns
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_schema=kcu.constraint_schema
 and tc.table_name=kcu.table_name
 and tc.constraint_name=kcu.constraint_name
where tc.constraint_schema='public'
  and tc.table_name in ('racing_events','race_players','race_questions','race_answers')
group by tc.table_name,tc.constraint_name,tc.constraint_type
order by tc.table_name,tc.constraint_type,tc.constraint_name;
