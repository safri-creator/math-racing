import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import StudentShell from "./StudentShell";

export default async function StudentLayout({children}:{children:React.ReactNode}){
 const sb=await createClient();const{data:{user}}=await sb.auth.getUser();if(!user)redirect("/login");
 const{data:profile}=await sb.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="student")redirect(profile?.role==="super_admin"?"/admin":"/teacher");
 return <StudentShell>{children}</StudentShell>;
}
