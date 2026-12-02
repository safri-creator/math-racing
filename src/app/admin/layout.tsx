import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import LogoutButton from "@/components/auth/LogoutButton";
import AdminNav from "@/components/layout/AdminNav";
export default async function AdminLayout({children}:{children:React.ReactNode}) {
 const sb=await createClient();const{data:{user}}=await sb.auth.getUser();if(!user)redirect("/login");
 const{data:profile}=await sb.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="super_admin")redirect(profile?.role==="student"?"/student":"/teacher");
 return <div className="mr-admin-shell min-h-screen md:grid md:grid-cols-[240px_1fr]"><aside className="mr-admin-sidebar border-r border-fuchsia-400/20 bg-[#100b2a] p-5"><Link href="/admin" className="font-racing text-xl font-black">MATH <span className="text-fuchsia-300">RACING</span><small className="block text-xs text-fuchsia-200">SUPER ADMIN</small></Link><AdminNav/><LogoutButton/></aside><main className="mr-admin-main min-w-0 p-4 md:p-6">{children}</main></div>;
}