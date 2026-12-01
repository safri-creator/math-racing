import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const has=(text,needle,message=needle)=>assert.ok(text.includes(needle),message);

test("V2 schema keeps role and score tables behind RLS",async()=>{
 const sql=await read("supabase/v2_core_schema.sql");
 for(const table of ["profiles","schools","classes","class_members","events","competitions","competition_participants","answers","scores","race_sessions","anti_cheat_logs","certificates"])
  has(sql,`alter table public.${table} enable row level security`,`RLS must be enabled for ${table}`);
});

test("student answer RPCs require the active hashed session token",async()=>{
 const sql=await read("supabase/v2_session_token_security.sql");
 has(sql,"session_token_hash=encode(digest(p_session_token,'sha256'),'hex')");
 has(sql,"create or replace function public.get_v2_question(");
 has(sql,"create or replace function public.submit_v2_answer(");
 has(sql,"p_session_token text");
 has(sql,"race_sessions_one_active_per_participant");
});

test("student question payload never contains the answer key",async()=>{
 const sql=await read("supabase/v2_session_token_security.sql");
 const start=sql.indexOf("create or replace function public.get_v2_question(");
 const end=sql.indexOf("revoke all on function public.get_v2_question",start);
 const fn=sql.slice(start,end);
 assert.ok(start>=0&&end>start,"session-protected question RPC must exist");
 assert.ok(!fn.includes("'correct_index'"),"question payload must not expose the correct index");
 has(fn,"session_token_hash=encode(digest(p_session_token");
});

test("class-bound events are created only for a teacher-owned class",async()=>{
 const sql=await read("supabase/v2_event_question_workflows.sql");
 has(sql,"p_class_id uuid default null");
 has(sql,"homeroom_teacher_id=v_uid or v_role='super_admin'");
 has(sql,"class_id,class_name,code");
});

test("competition timers, quotas, pause and result lock are server controlled",async()=>{
 const timer=await read("supabase/v2_pause_clock_and_start_state.sql");
 const rpc=await read("supabase/v2_competition_rpcs.sql");
 has(timer,"paused_total_seconds");
 has(timer,"question_deadline_at=question_deadline_at+make_interval");
 has(timer,"Kuota kategori ini sudah habis");
 has(rpc,"create or replace function public.lock_v2_results");
 has(rpc,"tie_break_ms");
});

test("certificate issuance and QR verification are server-side",async()=>{
 const sql=await read("supabase/v2_operational_rpcs.sql");
 has(sql,"create or replace function public.issue_v2_certificates");
 has(sql,"c.result_locked_at is null");
 has(sql,"create or replace function public.verify_v2_certificate");
});

test("username login is rate-limited and service-role credentials stay server-side",async()=>{
 const edge=await read("supabase/functions/login-with-identifier/index.ts");
 const login=await read("src/components/auth/LoginForm.tsx");
 has(edge,"auth.signInWithPassword");
 has(edge,'from("login_attempts")');
 has(edge,'.eq("succeeded",false)');
 has(login,"login-with-identifier");
 assert.ok(!login.includes("SERVICE_ROLE_KEY"));
});

test("answer options are shuffled per participant and the shuffled key stays private",async()=>{
 const sql=await read("supabase/v2_shuffled_options.sql");
 has(sql,"create table if not exists public.race_question_states");
 has(sql,"shuffled_choices jsonb not null");
 has(sql,"correct_shuffled_index smallint not null");
 has(sql,"jsonb_array_elements(v_shuffled) with ordinality");
 has(sql,"v_correct:=p_selected_index=v_correct_shuffled");
});


test("strict mode auto-disqualifies browser focus violations and revokes the race session",async()=>{
 const sql=await read("supabase/v2_strict_mode_auto_disqualify.sql");
 const student=await read("src/app/student/race/[eventId]/page.tsx");
 const scene=await read("src/components/racing/RacingScene.tsx");
 has(sql,"e.config->>'strict_mode'");
 has(sql,"and c.status='active'");
 has(sql,"e.config->>'require_fullscreen'");
 has(sql,"set status='disqualified'");
 has(sql,"set revoked_at=coalesce(revoked_at,now())");
 has(sql,"'auto_disqualified',v_disqualify");
 has(student,"MOTOR JATUH");
 has(student,'fallen:p.status==="disqualified"');
 has(scene,"fallen?: boolean");
});


test("first Super Admin bootstrap requires the trusted owner email and refuses re-bootstrap",async()=>{
 const sql=await read("supabase/v2_bootstrap_first_super_admin.sql");
 has(sql,"REPLACE-WITH-OWNER-EMAIL");
 has(sql,"lower(email)=lower(trim(v_admin_email))");
 has(sql,"email_confirmed_at is not null");
 has(sql,"role='super_admin'");
 has(sql,"A Super Admin already exists");
 has(sql,"privileged role selector or this SQL through public registration");
});


test("signup and password recovery callbacks stay on the active deployment origin",async()=>{
 const register=await read("src/app/register/page.tsx");
 const recovery=await read("src/app/forgot-password/page.tsx");
 has(register,"emailRedirectTo:`${window.location.origin}/auth/callback`");
 has(recovery,"redirectTo:`${location.origin}/auth/callback?next=/update-password`");
});


test("starting a competition atomically activates students who joined while waiting",async()=>{
 const sql=await read("supabase/v2_start_waiting_participants.sql");
 has(sql,"set status='playing'");
 has(sql,"where competition_id=c.id and status='waiting'");
 has(sql,"get diagnostics v_activated = row_count");
 const student=await read("src/app/student/race/[eventId]/page.tsx");
 has(student,'player?.status!=="playing"');
 has(student,'getQuestion(question.difficulty||difficulty,true)');
});

test("a student cannot replace an unanswered active question by switching categories",async()=>{
 const student=await read("src/app/student/race/[eventId]/page.tsx");
 has(student,"async function getQuestion(level:string,force=false)");
 has(student,"(question&&!force)");
 has(student,"Boolean(question)||player?.status!==\"playing\"");
});


test("role-specific sign-in checks the database role before opening a dashboard",async()=>{
 const form=await read("src/components/auth/LoginForm.tsx");
 const routes=await read("src/app/login/[role]/page.tsx");
 has(form,"profile.role !== expectedRole");
 has(form,"await sb.auth.signOut()");
 has(routes,'role === "student"');
 has(routes,'role === "teacher"');
 has(routes,'role === "admin"');
});

test("teacher Live Race provides an event picker when opened from the sidebar",async()=>{
 const live=await read("src/app/teacher/live/LivePageClient.tsx");
 has(live,'aria-label="Pilih event untuk dipantau"');
 has(live,'router.replace("/teacher/live?event=" + data[0].id)');
});


test("landing page uses the approved full reference artwork and keeps all entry routes functional",async()=>{
 const page=await read("src/app/page.tsx");
 const css=await read("src/app/globals.css");
 const artwork=await read("public/math-racing-reference.png");
 has(page,'src="/math-racing-reference.png"');
 has(page,'href="/register"');
 has(page,'href="/roles"');
 has(page,'aria-label="Daftar"');
 has(page,'aria-label="Login"');
 has(page,'aria-label="Daftar sekarang"');
 has(page,'aria-label="Masuk ke arena"');
 has(css,"aspect-ratio:1677 / 938");
 has(css,".mr-exact-top-register");
 has(css,".mr-exact-top-login");
 has(css,".mr-exact-main-register");
 has(css,".mr-exact-enter-arena");
 assert.ok(artwork.length>1000000,"full-resolution reference image must be committed");
});

test("landing reference image preserves the original 1677x938 canvas and accessible hotspots",async()=>{
 const page=await read("src/app/page.tsx");
 const css=await read("src/app/globals.css");
 has(page,"fetchPriority=\"high\"");
 has(page,'alt="MATH RACING — Race Your Brain, Be The Champion"');
 has(css,".mr-exact-hotspot:focus-visible");
 has(css,"object-fit:fill");
 has(css,"width:min(100vw,178.78465vh)");
});

test("3D homepage arena has sunset sky, crowd, illuminated chevrons and a full finish gantry",async()=>{
 const scene=await read("src/components/racing/RacingScene.tsx");
 has(scene,"function ArenaSky()");
 has(scene,"function StadiumCrowd()");
 has(scene,"<StadiumCrowd />");
 has(scene,"Long colored light reflections on the wet asphalt");
 has(scene,"LED cyan chevrons along both track barriers");
 has(scene,"Championship flags above the grandstands");
 has(scene,"finish-check-");
 has(scene,"mr-ref-finish-banner");
});

test("showcase leaderboard labels are anchored to each 3D motorcycle, not fixed screen coordinates",async()=>{
 const page=await read("src/app/page.tsx");
 const scene=await read("src/components/racing/RacingScene.tsx");
 assert.ok(!page.includes("mr-ref-racer-labels"),"fixed-position overlay labels must not be used");
 has(scene,'className={"mr-ref-racer-label " + (rank === 1 ? "leader" : "")}');
 has(scene,'<Html position={[0, 2.55, -0.12]} center>');
 has(scene,"Math.max(0, Math.min(100, progress))");
});


test("desktop homepage stays fully visible at laptop heights and the hero is not dimmed by the frame overlay",async()=>{
 const css=await read("src/app/globals.css");
 has(css,".mr-ref-frame:after{z-index:1!important}");
 has(css,".mr-ref-hero{z-index:2!important}");
 has(css,".mr-ref-frame{height:100svh!important;min-height:0!important}");
 has(css,"@media(min-width:761px) and (max-height:820px)");
 has(css,".mr-ref-features article{");
});

test("3D showcase sky remains visible beyond the scene fog and riders are spread toward the foreground",async()=>{
 const scene=await read("src/components/racing/RacingScene.tsx");
 has(scene,"depthWrite={false} fog={false}");
 has(scene,"const z = -12 - (Math.min(100, Math.max(0, progress)) - 40) * 2.2;");
 has(scene,"new THREE.Vector3(0, 7.0, 21)");
 has(scene,"new THREE.Vector3(0, 1.05, -40)");
});


test("desktop hero scales proportionally to the 1677x938 reference at common laptop viewport heights",async()=>{
 const css=await read("src/app/globals.css");
 has(css,"grid-template-columns:minmax(0,42%) minmax(0,58%)!important");
 has(css,"font-size:clamp(42px,min(4.55vw,8.1vh),78px)!important");
 has(css,"font-size:clamp(16px,min(1.68vw,2.95vh),28px)!important");
 has(css,"min-height:clamp(48px,min(7.9vh,4.4vw),74px)!important");
 has(css,"min-height:clamp(70px,min(12.4vh,6.9vw),116px)!important");
 has(css,"height:clamp(44px,min(6.6vh,3.7vw),62px)!important");
});


test("3D arena track renders immediately without waiting for remote HDR or motorcycle assets",async()=>{
 const scene=await read("src/components/racing/RacingScene.tsx");
 const core=scene.slice(scene.indexOf("{/* Keep the core arena synchronous"),scene.indexOf("</Canvas>"));
 has(core,"<Track />");
 has(core,"<CameraRig riders={defaults} showcase={showcase} />");
 has(core,"<Suspense fallback={null}><Environment preset=\"night\" /></Suspense>");
 assert.ok(!core.startsWith("<Suspense fallback={null}>"),"the entire scene must not be wrapped in a remote-asset suspense boundary");
 has(core,"<Suspense fallback={<Bike {...r} showcase />}>");
});


test("showcase 3D composition keeps the proven camera, sky and procedural rider fallback",async()=>{
 const scene=await read("src/components/racing/RacingScene.tsx");
 has(scene,"new THREE.SphereGeometry(150, 48, 32)");
 has(scene,"const z = -12 - (Math.min(100, Math.max(0, progress)) - 40) * 2.2;");
 has(scene,"scale={1.95}");
 has(scene,"fov: showcase ? 44 : 60");
 has(scene,"fov={showcase ? 44 : 60}");
 has(scene,"new THREE.Vector3(0, 1.05, -40)");
});

test("desktop hero copy gutter and CTA width follow the reference image margins",async()=>{
 const css=await read("src/app/globals.css");
 has(css,".mr-ref-copy{padding-left:3.3vw!important}");
 has(css,"transform:scaleX(1.08);transform-origin:left center");
 has(css,"font-size:clamp(13px,min(1.6vw,2.7vh),24px)!important");
});
