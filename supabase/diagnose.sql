-- MATH RACING READ-ONLY DATABASE DIAGNOSTIC
-- Paste this into Supabase SQL Editor and click Run.
-- This query DOES NOT modify tables, policies, functions, or data.
with expected_columns(table_name, column_name) as (
  values
    ('racing_events','id'),('racing_events','teacher_id'),('racing_events','title'),('racing_events','code'),
    ('racing_events','class_name'),('racing_events','status'),('racing_events','game_mode'),
    ('racing_events','total_duration_minutes'),('racing_events','turbo_quota'),('racing_events','atraksi_quota'),
    ('racing_events','kecepatan_quota'),('racing_events','turbo_time_limit_seconds'),
    ('racing_events','atraksi_time_limit_seconds'),('racing_events','kecepatan_time_limit_seconds'),
    ('racing_events','question_time_limit_seconds'),('racing_events','anti_cheat_enabled'),
    ('racing_events','strict_mode'),('racing_events','require_fullscreen'),('racing_events','log_focus_changes'),
    ('racing_events','race_started_at'),('racing_events','race_ends_at'),
    ('race_questions','id'),('race_questions','event_id'),('race_questions','prompt'),('race_questions','choices'),
    ('race_questions','correct_index'),('race_questions','position'),('race_questions','difficulty'),
    ('race_players','id'),('race_players','event_id'),('race_players','name'),('race_players','class_name'),
    ('race_players','school'),('race_players','progress'),('race_players','correct_count'),('race_players','wrong_count'),
    ('race_players','status'),('race_players','joined_at'),('race_players','current_question_index'),
    ('race_players','current_question_started_at'),('race_players','unanswered_count'),('race_players','finished_at'),
    ('race_players','session_token_hash'),('race_players','violation_count'),('race_players','violation_reason'),
    ('race_players','violation_at'),('race_players','disqualified'),('race_players','disqualification_reason'),
    ('race_players','turbo_answered'),('race_players','atraksi_answered'),('race_players','kecepatan_answered'),
    ('race_players','strategy_question_id'),('race_players','strategy_question_started_at'),
    ('race_answers','id'),('race_answers','player_id'),('race_answers','question_id'),('race_answers','answer_index'),
    ('race_answers','is_correct'),('race_answers','elapsed_ms'),('race_answers','created_at'),
    ('race_violations','id'),('race_violations','player_id'),('race_violations','event_id'),
    ('race_violations','client_event_id'),('race_violations','violation_type'),('race_violations','details'),
    ('race_violations','occurred_at'),
    ('race_recovery_actions','id'),('race_recovery_actions','event_id'),('race_recovery_actions','player_id'),
    ('race_recovery_actions','teacher_id'),('race_recovery_actions','reason'),('race_recovery_actions','recovered_at')
),
expected_functions(function_name) as (
  values ('join_race'),('get_race_questions'),('submit_race_answer'),('report_race_violation'),
    ('get_my_race_player'),('finish_race'),('teacher_recover_player'),('get_next_strategy_question'),
    ('submit_strategy_answer'),('get_player_event_info'),('get_race_questions_teacher'),('teacher_start_race')
),
column_checks as (
  select 'COLUMN'::text as check_type,
    e.table_name||'.'||e.column_name as item,
    case when c.column_name is null then 'MISSING' else 'OK' end as status
  from expected_columns e
  left join information_schema.columns c
    on c.table_schema='public' and c.table_name=e.table_name and c.column_name=e.column_name
),
function_checks as (
  select 'FUNCTION'::text as check_type, e.function_name as item,
    case when p.proname is null then 'MISSING' else 'OK' end as status
  from expected_functions e
  left join (select distinct proname from pg_proc where pronamespace='public'::regnamespace) p
    on p.proname=e.function_name
),
table_checks as (
  select 'TABLE'::text as check_type, t.table_name as item,
    case when c.table_name is null then 'MISSING' else 'OK' end as status
  from (values ('racing_events'),('race_questions'),('race_players'),('race_answers'),('race_violations'),('race_recovery_actions')) t(table_name)
  left join information_schema.tables c
    on c.table_schema='public' and c.table_name=t.table_name
),
rls_checks as (
  select 'RLS'::text as check_type, t.table_name as item,
    case when c.relrowsecurity then 'OK' else 'NOT ENABLED' end as status
  from (values ('racing_events'),('race_questions'),('race_players'),('race_answers'),('race_violations'),('race_recovery_actions')) t(table_name)
  left join pg_class c on c.oid=to_regclass('public.'||t.table_name)
)
select check_type, item, status
from (
  select * from table_checks
  union all select * from column_checks
  union all select * from function_checks
  union all select * from rls_checks
) checks
order by case check_type when 'TABLE' then 1 when 'COLUMN' then 2 when 'FUNCTION' then 3 else 4 end, item;
