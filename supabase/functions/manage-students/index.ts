// MATH RACING account administration. Deploy as Supabase Edge Function: manage-students
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function makePassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return "Mr!" + Array.from(bytes, b => b.toString(36).padStart(2,"0")).join("").slice(0,15) + "9a";
}
function clean(v: unknown, max = 120) { return String(v ?? "").trim().slice(0,max); }
function safeEmail(v: unknown) { return clean(v,254).toLowerCase(); }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" },405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Konfigurasi Supabase Edge Function belum lengkap." },500);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i,"");
  if (!jwt) return reply({ error: "Login guru diperlukan." },401);

  const callerClient = createClient(url,anon,{global:{headers:{Authorization:`Bearer ${jwt}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const { data: authData, error: authError } = await callerClient.auth.getUser(jwt);
  if (authError || !authData.user) return reply({ error: "Sesi login tidak valid." },401);

  const admin = createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const { data: callerProfile, error: callerProfileError } = await admin.from("profiles").select("role").eq("id",authData.user.id).maybeSingle();
  if (callerProfileError || !callerProfile || !["teacher","super_admin"].includes(callerProfile.role))
    return reply({ error: "Akun ini belum memiliki role guru. Minta Super Admin menetapkan role." },403);

  let input: any;
  try { input = await req.json(); } catch { return reply({ error: "Format permintaan tidak valid." },400); }
  const action = clean(input?.action,40);
  let students: Array<{name:string,email:string,class_name:string,school:string}> = [];

  if (action === "seed_test_accounts") {
    if (Deno.env.get("MATH_RACING_DEMO_MODE") !== "true")
      return reply({ error: "Akun uji coba hanya boleh dibuat pada project staging dengan MATH_RACING_DEMO_MODE=true." },403);
    students = Array.from({length:10},(_,i)=>({
      name:`Siswa Uji ${String(i+1).padStart(2,"0")}`,
      email:`mathracing.test${String(i+1).padStart(2,"0")}@example.com`,
      class_name:"Kelas Uji",
      school:"Sekolah Uji MATH RACING"
    }));
  } else if (action === "bulk_create") {
    if (!Array.isArray(input?.students) || input.students.length < 1 || input.students.length > 100)
      return reply({ error: "Masukkan 1 sampai 100 data siswa." },400);
    students = input.students.map((s:any)=>({
      name:clean(s.name,120), email:safeEmail(s.email),
      class_name:clean(s.class_name,80), school:clean(s.school,160)
    }));
  } else {
    return reply({ error: "Aksi tidak dikenal." },400);
  }

  const seen = new Set<string>();
  const results = [];
  for (const student of students) {
    if (!student.name || !student.class_name || !student.school || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.email)) {
      results.push({ ...student, status:"gagal", message:"Nama, email, kelas, sekolah wajib diisi dan email harus valid." });
      continue;
    }
    if (seen.has(student.email)) {
      results.push({ ...student, status:"gagal", message:"Email duplikat dalam daftar." });
      continue;
    }
    seen.add(student.email);
    const password = makePassword();
    const metadata = {role:"student",full_name:student.name,class_name:student.class_name,school:student.school};
    let userId: string | undefined;
    const { data: created, error } = await admin.auth.admin.createUser({
      email:student.email, password, email_confirm:true, user_metadata:metadata
    });
    if (error) {
      if (action === "seed_test_accounts" && /already|registered|exists/i.test(error.message)) {
        const { data: listed, error: listError } = await admin.auth.admin.listUsers({page:1,perPage:1000});
        const existing = listed?.users?.find((u:any)=>u.email?.toLowerCase()===student.email);
        if (listError || !existing) {
          results.push({ ...student, status:"gagal", message:error.message });
          continue;
        }
        const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(existing.id,{password,user_metadata:metadata,email_confirm:true});
        if (updateError) {
          results.push({ ...student, status:"gagal", message:updateError.message });
          continue;
        }
        userId = updated.user.id;
      } else {
        results.push({ ...student, status:"gagal", message:error.message });
        continue;
      }
    } else {
      userId = created.user.id;
    }
    const { error: profileError } = await admin.from("profiles")
      .update({ created_by:authData.user.id, school_name:student.school, class_name:student.class_name, full_name:student.name })
      .eq("id",userId);
    if (profileError) {
      results.push({ ...student, status:"gagal", message:"Akun Auth dibuat tetapi profil gagal disiapkan: "+profileError.message, user_id:userId });
      continue;
    }
    results.push({ ...student, status:"berhasil", user_id:userId, password });
  }
  return reply({ action, created:results.filter(r=>r.status==="berhasil").length, results });
});
