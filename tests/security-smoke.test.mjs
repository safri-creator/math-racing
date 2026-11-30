import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");

test("V2 schema keeps role and score tables behind RLS",async()=>{
 const sql=await read("supabase/v2_core_schema.sql");
 for(const table of ["profiles","schools","classes","class_members","events","competitions","competition_participants","answers","scores","race_sessions","race_question_states","anti_cheat_logs","certificates"])
  assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security","i"),`RLS must be enabled for ${table}`);
});

test("student answer RPCs require the server-issued active session token",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 assert.match(sql,/create or replace function public\.assert_v2_race_session\(p_participant_id uuid,p_session_token text\)/i);
 assert.match(sql,/session_token_hash=encode\(digest\(p_session_token,'sha256'\),'hex'\)/i);
 assert.match(sql,/create or replace function public\.get_v2_question\([\s\S]*?p_session_token text/i);
 assert.match(sql,/create or replace function public\.submit_v2_answer\([\s\S]*?p_session_token text/i);
 assert.match(sql,/drop function if exists public\.get_v2_question\(uuid\);/i);
 assert.match(sql,/drop function if exists public\.get_v2_question\(uuid,text\);/i);
});

test("student question payload never contains the answer key",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 const start=sql.lastIndexOf("create or replace function public.get_v2_question(");
 const end=sql.indexOf("revoke all on function public.get_v2_question(uuid,text,text)",start);
 const fn=sql.slice(start,end);
 assert.ok(start>=0&&end>start,"session-protected question RPC must exist");
 assert.doesNotMatch(fn,/['"]correct_index['"]\s*,/i);
 assert.match(fn,/public\.assert_v2_race_session\(p\.id,p_session_token\)/i);
});

test("class-bound events reject students outside the event class",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 assert.match(sql,/create or replace function public\.create_v2_event\([\s\S]*?p_class_id uuid default null/i);
 assert.match(sql,/if e\.class_id is not null and not exists\(select 1 from public\.class_members/i);
});

test("competition timers, quotas, and results are controlled by database RPCs",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 assert.match(sql,/create or replace function public\.control_v2_competition/i);
 assert.match(sql,/paused_at=clock_timestamp\(\)/i);
 assert.match(sql,/question_deadline_at=question_deadline_at\+make_interval/i);
 assert.match(sql,/Kuota soal tingkat ini sudah habis/i);
 assert.match(sql,/create or replace function public\.lock_v2_results/i);
 assert.match(sql,/tie_break_ms/i);
});

test("certificate issuance and QR verification are server-side",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 assert.match(sql,/create or replace function public\.issue_v2_certificates/i);
 assert.match(sql,/c\.result_locked_at is null/i);
 assert.match(sql,/create or replace function public\.verify_v2_certificate/i);
});

test("username login does not expose service-role credentials to browser code",async()=>{
 const edge=await read("supabase/functions/login-with-identifier/index.ts");
 const login=await read("src/app/login/page.tsx");
 assert.match(edge,/auth\.signInWithPassword/);
 assert.match(edge,/consume_v2_login_attempt/);
 assert.match(login,/login-with-identifier/);
 assert.doesNotMatch(login,/SERVICE_ROLE_KEY/i);
});


test("answer choices are shuffled per participant and the shuffled key stays private",async()=>{
 const sql=await read("supabase/v2_operational_fixes.sql");
 assert.match(sql,/create table if not exists public\.race_question_states/i);
 assert.match(sql,/shuffled_choices jsonb not null/i);
 assert.match(sql,/correct_shuffled_index smallint not null/i);
 assert.match(sql,/jsonb_agg\(value order by new_idx\)/i);
 assert.match(sql,/v_correct:=\(p_selected_index=v_correct_index\)/i);
});
