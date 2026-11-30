import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Activity, BookOpen, School, Trophy, Users, ShieldCheck } from "lucide-react";

export default async function AdminHome() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await sb.from("profiles").select("role,full_name").eq("id",user.id).single();
  if (profile?.role !== "super_admin") redirect(profile?.role === "student" ? "/student" : "/teacher");
  const [{count:students},{count:teachers},{count:schools},{count:events},{count:questions}] = await Promise.all([
    sb.from("profiles").select("id",{count:"exact",head:true}).eq("role","student"),
    sb.from("profiles").select("id",{count:"exact",head:true}).eq("role","teacher"),
    sb.from("schools").select("id",{count:"exact",head:true}),
    sb.from("events").select("id",{count:"exact",head:true}),
    sb.from("questions").select("id",{count:"exact",head:true}),
  ]);
  const cards = [[Users,"SISWA",students],[ShieldCheck,"GURU",teachers],[School,"SEKOLAH",schools],[Trophy,"EVENT",events],[BookOpen,"BANK SOAL",questions],[Activity,"STATUS SISTEM","ONLINE"]] as const;
  return <div className="space-y-6"><header><p className="stat-label">GLOBAL RACE CONTROL</p><h1 className="font-racing mt-2 text-2xl">SUPER ADMIN COMMAND CENTER</h1><p className="text-blue-100/60">Selamat datang, {profile?.full_name || user.email}</p></header><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([Icon,label,value])=><div className="stat-card" key={label}><Icon className="mb-3 h-5 w-5 text-cyan-300"/><div className="stat-label">{label}</div><div className="stat-value">{value ?? 0}</div></div>)}</div><section className="glass p-5"><h2 className="panel-title">PENGELOLAAN GLOBAL</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><Link className="sidebar-link" href="/admin/users">👥 Kelola akun guru dan siswa →</Link><Link className="sidebar-link" href="/admin/schools">🏫 Kelola sekolah →</Link><Link className="sidebar-link" href="/admin/events">🏁 Pantau seluruh event →</Link><Link className="sidebar-link" href="/admin/audit">🛡 Audit aktivitas dan keamanan →</Link></div></section></div>;
}
