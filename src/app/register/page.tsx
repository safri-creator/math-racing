"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NeonButton } from "@/components/ui/NeonButton";

export default function RegisterPage(){
 const [form,setForm]=useState({full_name:"",username:"",email:"",password:"",confirm:"",school:"",class_name:"",nis:""});
 const [agree,setAgree]=useState(false);const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [done,setDone]=useState(false);const router=useRouter();
 function set(k:keyof typeof form,v:string){setForm(old=>({...old,[k]:v}));}
 async function submit(e:React.FormEvent){e.preventDefault();setError("");if(form.password.length<8)return setError("Password minimal 8 karakter.");if(form.password!==form.confirm)return setError("Konfirmasi password tidak cocok.");if(!agree)return setError("Setujui ketentuan penggunaan.");setLoading(true);try{
  const sb=createClient();const {data,error}=await sb.auth.signUp({email:form.email.trim().toLowerCase(),password:form.password,options:{emailRedirectTo:`${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/auth/callback`,data:{full_name:form.full_name.trim(),username:form.username.trim().toLowerCase(),nis:form.nis.trim(),school:form.school.trim(),class_name:form.class_name.trim()}}});if(error)throw error;
  if(data.session){router.replace("/student");router.refresh();}else setDone(true);
 }catch(err){setError(err instanceof Error?err.message:"Pendaftaran gagal.");}finally{setLoading(false);}}
 return <main className="grid min-h-screen place-items-center px-5 py-10"><section className="glass w-full max-w-2xl p-7"><Link href="/" className="font-racing text-lg font-black">🏁 MATH <span className="text-amber-400">RACING</span></Link><h1 className="mt-6 font-racing text-2xl">REGISTRASI PEMBALAP</h1>{done?<div className="mt-6 rounded-xl border border-green-400/40 bg-green-950/30 p-5"><h2 className="font-racing text-green-300">PENDAFTARAN DITERIMA</h2><p className="mt-2">Periksa email untuk verifikasi akun, kemudian login.</p><Link href="/login" className="mt-4 inline-block text-cyan-300">Ke halaman login →</Link></div>:<form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
 {([["full_name","Nama lengkap"],["username","Username"],["email","Email"],["school","Asal sekolah"],["class_name","Kelas"]] as const).map(([k,label])=><label key={k} className="text-sm font-bold text-blue-100">{label}<input className="input-neon mt-1" required type={k==="email"?"email":"text"} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
 <label className="text-sm font-bold text-blue-100">Password<input className="input-neon mt-1" type="password" minLength={8} required value={form.password} onChange={e=>set("password",e.target.value)}/></label>
 <label className="text-sm font-bold text-blue-100">Konfirmasi password<input className="input-neon mt-1" type="password" required value={form.confirm} onChange={e=>set("confirm",e.target.value)}/></label>
 <label className="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> Saya setuju dengan ketentuan penggunaan MATH RACING.</label>
 {error&&<p role="alert" className="sm:col-span-2 rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-sm text-red-200">{error}</p>}<div className="sm:col-span-2"><NeonButton type="submit" disabled={loading}>{loading?"MEMBUAT AKUN…":"DAFTAR SEKARANG"}</NeonButton></div></form>}<p className="mt-5 text-sm text-blue-100/60">Sudah punya akun? <Link href="/login" className="text-cyan-300">Login</Link></p></section></main>;
}
