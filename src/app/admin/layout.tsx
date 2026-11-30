import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import LogoutButton from "@/components/auth/LogoutButton";
export default async function AdminLayout({children}:{children:React.ReactNode}) {
 const sb=await createClient();const{data:{user}}=await sb.auth.getUser();if(!user)redirect("/login");
 const{data:profile}=await sb.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="super_admin")redirect(profile?.role==="student"?"/student":"/teacher");
 return <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]"><aside className="border-r border-fuchsia-400/20 bg-[#100b2a] p-5"><Link href="/admin" className="font-racing text-xl font-black">MATH <span className="text-fuchsia-300">RACING</span><small className="block text-xs text-fuchsia-200">SUPER ADMIN</small></Link><nav className="mt-8 grid gap-3 text-sm"><Link href="/admin">Overview</Link><Link href="/admin/users">Akun Guru</Link><Link href="/admin/schools">Sekolah</Link><Link href="/admin/events">Semua Event</Link><Link href="/admin/audit">Audit Sistem</Link></nav><LogoutButton/></aside><main className="p-6">{children}</main></div>;
}