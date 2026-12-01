"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { roleHome, isUserRole } from "@/lib/auth/roles";
import { NeonButton } from "@/components/ui/NeonButton";

export default function LoginPage(){
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [loading,setLoading]=useState(false); const [error,setError]=useState("");
  const router=useRouter();
  async function submit(e:React.FormEvent){e.preventDefault();setLoading(true);setError("");try{
    const sb=createClient();const {data,error}=await sb.functions.invoke("login-with-identifier",{body:{identifier:email.trim(),password}});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    if(!data?.access_token||!data?.refresh_token)throw new Error("Login server tidak mengembalikan sesi.");
    const {data:sessionData,error:sessionError}=await sb.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
    if(sessionError)throw sessionError;
    if(!sessionData.user)throw new Error("Sesi login tidak ditemukan.");
    const { data: profile, error: profileError } = await sb.from("profiles").select("role").eq("id",sessionData.user.id).single();
    if(profileError || !isUserRole(profile?.role)){await sb.auth.signOut();throw new Error("Role akun belum diatur oleh administrator.");}
    router.replace(roleHome(profile.role));router.refresh();
  }catch(err){setError(err instanceof Error?err.message:"Login gagal.");}finally{setLoading(false);}}
  return <main className="mr-auth-page grid min-h-screen place-items-center px-5 py-12"><section className="mr-auth-card glass w-full max-w-md p-7"><Link href="/" className="font-racing text-lg font-black">🏁 MATH <span className="text-amber-400">RACING</span></Link><h1 className="mt-7 font-racing text-2xl">LOGIN PEMBALAP</h1><p className="mb-6 mt-2 text-blue-100/65">Masuk menggunakan username atau email dan password.</p><form onSubmit={submit} className="grid gap-4"><label className="text-sm font-bold text-blue-100">Username atau email<input className="input-neon mt-1" type="text" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="text-sm font-bold text-blue-100">Password<input className="input-neon mt-1" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert" className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-sm text-red-200">{error}</p>}<NeonButton type="submit" disabled={loading}>{loading?"MEMERIKSA AKUN…":"LOGIN"}</NeonButton></form><div className="mt-5 flex justify-between text-sm text-cyan-200"><Link href="/forgot-password">Lupa password?</Link><Link href="/register">Daftar akun</Link></div></section></main>;
}
