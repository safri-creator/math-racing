import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import LogoutButton from "@/components/auth/LogoutButton";
import {Home,Radio,Trophy,BookOpen,Users,Medal,FileSpreadsheet,Settings} from "lucide-react";
const links=[["/teacher",Home,"Beranda"],["/teacher/live",Radio,"Live Race"],["/teacher/events",Trophy,"Event Balapan"],["/teacher/classes",Users,"Kelas & Sekolah"],["/teacher/questions",BookOpen,"Bank Soal"],["/teacher/students",Users,"Peserta"],["/teacher/results",Medal,"Hasil & Peringkat"],["/teacher/certificates",Medal,"Sertifikat"],["/teacher/reports",FileSpreadsheet,"Laporan Excel/PDF"],["/teacher/settings",Settings,"Pengaturan"]];
export default async function TeacherLayout({children}:{children:React.ReactNode}) {
 const sb=await createClient();const{data:{user}}=await sb.auth.getUser();if(!user)redirect("/login");
 const{data:profile}=await sb.from("profiles").select("role").eq("id",user.id).single();
 if(!profile||!["teacher","super_admin"].includes(profile.role))redirect(profile?.role==="student"?"/student":"/login");
 return <div className="mr-teacher-shell min-h-screen md:grid md:grid-cols-[230px_1fr]">
  <aside className="mr-teacher-sidebar border-r border-blue-400/20 bg-[#07132d] p-4"><Link href="/" className="font-racing text-xl font-black">🏁 MATH <span className="text-amber-400">RACING</span><small className="block font-body text-xs tracking-widest text-blue-200">GURU / ADMIN</small></Link>
   <nav aria-label="Navigasi guru" className="mr-teacher-nav mt-8 grid gap-2">{links.map(([href,Icon,label]:any)=><Link key={href} href={href} className="sidebar-link"><Icon className="h-4 w-4 text-cyan-300"/>{label}</Link>)}</nav><LogoutButton/>
  </aside><div className="min-w-0"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-400/20 bg-[#07112a]/90 px-5 py-4"><div><p className="font-racing text-sm">DASHBOARD GURU — LIVE RACE</p><small className="text-blue-200/70">RACE YOUR BRAIN. BE THE CHAMPION.</small></div><span className="rounded-full border border-green-400/40 bg-green-950/60 px-3 py-1 text-xs font-black text-green-300">● SYSTEM ONLINE</span></header><main className="p-4 md:p-6">{children}</main></div>
 </div>;
}