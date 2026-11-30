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
  if (action === "seed_demo_competition") {
    if (!url.includes("tipwlnnvijrkffehxrma.supabase.co"))
      return reply({ error: "Event demo hanya diizinkan pada project staging MATH RACING." },403);
    const {data:school}=await admin.from("schools").select("id").eq("created_by",authData.user.id).eq("name","Sekolah Uji MATH RACING").maybeSingle();
    let schoolId=school?.id;
    if(!schoolId){
      const {data:createdSchool,error}=await admin.from("schools").insert({name:"Sekolah Uji MATH RACING",created_by:authData.user.id}).select("id").single();
      if(error)return reply({error:"Gagal menyiapkan sekolah demo: "+error.message},500);
      schoolId=createdSchool.id;
    }
    const {data:klass}=await admin.from("classes").select("id").eq("homeroom_teacher_id",authData.user.id).eq("name","Kelas Uji").maybeSingle();
    let classId=klass?.id;
    if(!classId){
      const {data:createdClass,error}=await admin.from("classes").insert({name:"Kelas Uji",grade_level:"XI",school_id:schoolId,homeroom_teacher_id:authData.user.id}).select("id").single();
      if(error)return reply({error:"Gagal menyiapkan kelas demo: "+error.message},500);
      classId=createdClass.id;
    }
    const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>alphabet[b%alphabet.length]).join("");
    const config={game_mode:"strategy",turbo_quota:7,atraksi_quota:7,kecepatan_quota:6,turbo_time_limit_seconds:30,atraksi_time_limit_seconds:45,kecepatan_time_limit_seconds:60,strict_mode:true,require_fullscreen:true};
    const {data:eventData,error:eventError}=await callerClient.rpc("create_v2_event",{
      p_title:"MATH RACING — DEMO TKA XI",
      p_code:code,
      p_description:"Kompetisi contoh untuk menguji alur MATH RACING. Silakan gunakan akun siswa demo.",
      p_class_name:"Kelas Uji",
      p_duration_minutes:15,
      p_config:config,
      p_class_id:classId
    });
    if(eventError)return reply({error:"Gagal membuat event demo: "+eventError.message},400);
    const questions=[
      {prompt:"Hasil dari 25 × 4 + 10 adalah ....",choices:["100","110","120","130"],correct_index:1,difficulty:"turbo",category:"Aritmetika",explanation:"25 × 4 = 100, lalu 100 + 10 = 110."},
      {prompt:"Hasil dari 12 × 5 − 15 adalah ....",choices:["40","45","50","55"],correct_index:1,difficulty:"turbo",category:"Aritmetika",explanation:"12 × 5 = 60, lalu 60 − 15 = 45."},
      {prompt:"Hasil dari 144 ÷ 12 + 8 adalah ....",choices:["18","20","22","24"],correct_index:1,difficulty:"turbo",category:"Bilangan",explanation:"144 ÷ 12 = 12, kemudian 12 + 8 = 20."},
      {prompt:"Nilai 25% dari 200 adalah ....",choices:["25","40","50","60"],correct_index:2,difficulty:"turbo",category:"Persentase",explanation:"25% × 200 = 50."},
      {prompt:"Jika x + 15 = 32, nilai x adalah ....",choices:["15","16","17","18"],correct_index:2,difficulty:"turbo",category:"Aljabar",explanation:"x = 32 − 15 = 17."},
      {prompt:"Nilai dari 3² + 4² adalah ....",choices:["7","12","25","49"],correct_index:2,difficulty:"turbo",category:"Bilangan",explanation:"9 + 16 = 25."},
      {prompt:"Hasil dari 7 × 8 adalah ....",choices:["48","54","56","64"],correct_index:2,difficulty:"turbo",category:"Aritmetika",explanation:"7 × 8 = 56."},
      {prompt:"Segitiga siku-siku memiliki sisi siku-siku 6 cm dan 8 cm. Sisi miringnya adalah ....",choices:["8 cm","9 cm","10 cm","12 cm"],correct_index:2,difficulty:"atraksi",category:"Geometri",explanation:"Dengan Teorema Pythagoras, √(6² + 8²) = √100 = 10 cm."},
      {prompt:"Jika 2x + 5 = 17, nilai x adalah ....",choices:["5","6","7","8"],correct_index:1,difficulty:"atraksi",category:"Aljabar",explanation:"2x = 12 sehingga x = 6."},
      {prompt:"Luas lingkaran berjari-jari 7 cm dengan π = 22/7 adalah ....",choices:["144 cm²","154 cm²","164 cm²","174 cm²"],correct_index:1,difficulty:"atraksi",category:"Geometri",explanation:"L = πr² = 22/7 × 49 = 154 cm²."},
      {prompt:"Rata-rata dari 6, 8, dan 10 adalah ....",choices:["7","8","9","10"],correct_index:1,difficulty:"atraksi",category:"Statistika",explanation:"(6 + 8 + 10) ÷ 3 = 8."},
      {prompt:"Hasil dari 3/4 + 1/2 adalah ....",choices:["1","1,25","1,5","2"],correct_index:1,difficulty:"atraksi",category:"Bilangan",explanation:"3/4 + 2/4 = 5/4 = 1,25."},
      {prompt:"Perbandingan A : B = 2 : 3. Jika jumlah keduanya 25, nilai A adalah ....",choices:["8","10","12","15"],correct_index:1,difficulty:"atraksi",category:"Perbandingan",explanation:"Total bagian 5, satu bagian 5, maka A = 2 × 5 = 10."},
      {prompt:"Nilai 15% dari 300 adalah ....",choices:["30","40","45","60"],correct_index:2,difficulty:"atraksi",category:"Persentase",explanation:"0,15 × 300 = 45."},
      {prompt:"Nilai dari 2⁵ + 3² adalah ....",choices:["35","39","41","45"],correct_index:2,difficulty:"kecepatan",category:"Bilangan",explanation:"32 + 9 = 41."},
      {prompt:"Jika f(x) = 2x² − 3, nilai f(3) adalah ....",choices:["12","15","18","21"],correct_index:1,difficulty:"kecepatan",category:"Aljabar",explanation:"f(3) = 2(9) − 3 = 15."},
      {prompt:"Dalam kantong terdapat 3 bola merah dan 5 bola biru. Peluang mengambil bola merah adalah ....",choices:["1/8","3/8","1/2","5/8"],correct_index:1,difficulty:"kecepatan",category:"Peluang",explanation:"Peluang = 3 bola merah dari 8 bola = 3/8."},
      {prompt:"Pola bilangan 2, 6, 12, 20, .... Bilangan berikutnya adalah ....",choices:["24","28","30","32"],correct_index:2,difficulty:"kecepatan",category:"Pola Bilangan",explanation:"Selisihnya 4, 6, 8, berikutnya 10; jadi 20 + 10 = 30."},
      {prompt:"Diketahui x + y = 10 dan x − y = 2. Nilai x adalah ....",choices:["4","5","6","8"],correct_index:2,difficulty:"kecepatan",category:"Aljabar",explanation:"Menjumlahkan kedua persamaan menghasilkan 2x = 12, maka x = 6."},
      {prompt:"Median dari data 4, 7, 8, 10, 11 adalah ....",choices:["7","8","9","10"],correct_index:1,difficulty:"kecepatan",category:"Statistika",explanation:"Data sudah urut dan nilai tengahnya adalah 8."}
    ].map((q)=>({...q,points:q.difficulty==="turbo"?10:q.difficulty==="atraksi"?20:30}));
    const {data:imported,error:importError}=await callerClient.rpc("import_v2_questions",{p_event_id:eventData.event.id,p_questions:questions});
    if(importError)return reply({error:"Event demo dibuat, tetapi import soal gagal: "+importError.message,event_id:eventData.event.id,code},500);
    return reply({action,created_questions:imported?.imported||questions.length,event_id:eventData.event.id,competition_id:eventData.competition.id,code,class_id:classId});
  }

  let students: Array<{name:string,email:string,class_name:string,school:string}> = [];

  if (action === "seed_test_accounts") {
    if (!url.includes("tipwlnnvijrkffehxrma.supabase.co"))
      return reply({ error: "Akun uji coba hanya diizinkan pada project staging MATH RACING." },403);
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

  let demoSchoolId: string | null = null;
  let demoClassId: string | null = null;
  if (action === "seed_test_accounts") {
    const {data:school}=await admin.from("schools").select("id").eq("created_by",authData.user.id).eq("name","Sekolah Uji MATH RACING").maybeSingle();
    if (school) demoSchoolId=school.id;
    else {
      const {data:createdSchool,error:schoolError}=await admin.from("schools").insert({name:"Sekolah Uji MATH RACING",created_by:authData.user.id}).select("id").single();
      if(schoolError)return reply({error:"Gagal menyiapkan sekolah demo: "+schoolError.message},500);
      demoSchoolId=createdSchool.id;
    }
    const {data:klass}=await admin.from("classes").select("id").eq("homeroom_teacher_id",authData.user.id).eq("name","Kelas Uji").maybeSingle();
    if(klass)demoClassId=klass.id;
    else {
      const {data:createdClass,error:classError}=await admin.from("classes").insert({name:"Kelas Uji",grade_level:"XI",school_id:demoSchoolId,homeroom_teacher_id:authData.user.id}).select("id").single();
      if(classError)return reply({error:"Gagal menyiapkan kelas demo: "+classError.message},500);
      demoClassId=createdClass.id;
    }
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
      .update({ created_by:authData.user.id, school_id:action==="seed_test_accounts"?demoSchoolId:null, school_name:student.school, class_name:student.class_name, full_name:student.name })
      .eq("id",userId);
    if (profileError) {
      results.push({ ...student, status:"gagal", message:"Akun Auth dibuat tetapi profil gagal disiapkan: "+profileError.message, user_id:userId });
      continue;
    }
    if (action === "seed_test_accounts" && demoClassId) {
      const {error:memberError}=await admin.from("class_members").upsert({class_id:demoClassId,student_id:userId},{onConflict:"class_id,student_id",ignoreDuplicates:true});
      if(memberError){results.push({...student,status:"gagal",message:"Akun dibuat tetapi keanggotaan kelas gagal: "+memberError.message,user_id:userId});continue;}
    }
    results.push({ ...student, status:"berhasil", user_id:userId, password });
  }
  return reply({ action, created:results.filter(r=>r.status==="berhasil").length, results });
});
