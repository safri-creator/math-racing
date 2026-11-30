import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");

test("V2 schema keeps role and score tables behind RLS",async()=>{
 const sql=await read("supabase/v2_core_schema.sql");
 for(const table of ["profiles","schools","classes","class_members","events","competitions","competition_participants","answers","scores","race_sessions","anti_cheat_logs","certificates"])
  assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security","i"),`RLS must be enabled for ${table}`);
});

test("student answer RPCs require the active hashed session token",async()=>{
 const sql=await read("supabase/v2_session_token_security.sql");
 assert.match(sql,/session_token_hash=encode\\(digest\\(p_session_token,'sha256'\\),'hex'\\)/i);
 assert.match(sql,/create or replace function public\\.get_v2_question\\([\\s\\S]*?p_session_token text/i);
 assert.match(sql,/create or replace function public\\.submit_v2_answer\\([\\s\\S]*?p_session_token text/i);
 assert.match(sql,/race_sessions_one_active_per_participant/i);
});

test("student question payload never contains the answer key",async()=>{
 const sql=await read("supabase/v2_session_token_security.sql");
 const start=sql.indexOf("create or replace function public.get_v2_question(");
 const end=sql.indexOf("revoke all on function public.get_v2_question",start);
 const fn=sql.slice(start,end);
 assert.ok(start>=0&&end>start,"session-protected question RPC must exist");
 assert.doesNotMatch(fn,/['"]correct_index['"]\\s*,/i);
 assert.match(fn,/session_token_hash=encode\\(digest\\(p_session_token/i);
});

test("class-bound events are created only for a teacher-owned class",async()=>{
 const sql=await read("supabase/v2_event_question_workflows.sql");
 assert.match(sql,/p_class_id uuid default null/i);
 assert.match(sql,/homeroom_teacher_id=v_uid or v_role='super_admin'/i);
 assert.match(sql,/insert into public.events\\([\\s\\S]*?class_id,class_name,code/i);
});

test("competition timers, quotas, pause and result lock are server controlled",async()=>{
 const timer=await read("supabase/v2_pause_clock_and_start_state.sql");
 const rpc=await read("supabase/v2_competition_rpcs.sql");
 assert.match(timer,/paused_total_seconds/);
 assert.match(timer,/question_deadline_at=question_deadline_at\+make_interval/i);
 assert.match(timer,/Kuota kategori ini sudah habis/i);
 assert.match(rpc,/create or replace function public\\.lock_v2_results/i);
 assert.match(rpc,/tie_break_ms/i);
});

test("certificate issuance and QR verification are server-side",async()=>{
 const sql=await read("supabase/v2_operational_rpcs.sql");
 assert.match(sql,/create or replace function public\\.issue_v2_certificates/i);
 assert.match(sql,/c\\.result_locked_at is null/i);
 assert.match(sql,/create or replace function public\\.verify_v2_certificate/i);
});

test("username login is rate-limited and service-role credentials stay server-side",async()=>{
 const edge=await read("supabase/functions/login-with-identifier/index.ts");
 const login=await read("src/app/login/page.tsx");
 assert.match(edge,/auth\\.signInWithPassword/);
 assert.match(edge,/from\\("login_attempts"\\)/);
 assert.match(edge,/succeeded",false/);
 assert.match(login,/login-with-identifier/);
 assert.doesNotMatch(login,/SERVICE_ROLE_KEY/i);
});

test("answer options are shuffled per participant and the shuffled key stays private",async()=>{
 const sql=await read("supabase/v2_shuffled_options.sql");
 assert.match(sql,/create table if not exists public\\.race_question_states/i);
 assert.match(sql,/shuffled_choices jsonb not null/i);
 assert.match(sql,/correct_shuffled_index smallint not null/i);
 assert.match(sql,/jsonb_array_elements\\(v_shuffled\\) with ordinality/i);
 assert.match(sql,/v_correct:=p_selected_index=v_correct_shuffled/i);
});
