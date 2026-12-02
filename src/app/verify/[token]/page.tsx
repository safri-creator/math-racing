"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {createClient} from "@/lib/supabase/client";
import {CheckCircle2,ShieldX} from "lucide-react";

export default function VerifyCertificate(){
 const params=useParams<{token:string}>();const [result,setResult]=useState<any>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{(async()=>{const sb=createClient();const{data,error}=await sb.rpc("verify_v2_certificate",{p_qr_payload:decodeURIComponent(params.token)});if(error)throw error;setResult(data);})().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[params.token]);
 return <main className="mr-auth-page grid min-h-screen place-items-center p-5"><section className="mr-auth-card glass w-full max-w-xl p-7 text-center">{loading?<p className="text-cyan-200">Memverifikasi sertifikat…</p>:error?<p className="text-red-300">{error}</p>:result?.valid?<><CheckCircle2 className="mx-auto h-16 w-16 text-green-400"/><p className="stat-label mt-4">MATH RACING · CERTIFICATE CHECK</p><h1 className="font-racing mt-2 text-2xl text-green-300">SERTIFIKAT VALID</h1><div className="mt-6 grid gap-3 text-left"><div><small className="text-blue-200/60">Nomor sertifikat</small><p className="font-bold">{result.certificate_no}</p></div><div><small className="text-blue-200/60">Nama peserta</small><p className="font-bold">{result.student_name}</p></div><div><small className="text-blue-200/60">Kompetisi</small><p className="font-bold">{result.event_title}</p></div><div><small className="text-blue-200/60">Penghargaan</small><p className="font-bold">{String(result.kind).replaceAll("_"," ").toUpperCase()} {result.rank? "· Peringkat "+result.rank:""}</p></div><div><small className="text-blue-200/60">Tanggal terbit</small><p className="font-bold">{new Date(result.issued_at).toLocaleDateString("id-ID",{dateStyle:"long"})}</p></div></div></>:<><ShieldX className="mx-auto h-16 w-16 text-red-400"/><h1 className="font-racing mt-4 text-2xl text-red-300">SERTIFIKAT TIDAK VALID</h1><p className="mt-2 text-blue-100/60">Kode verifikasi tidak ditemukan atau hasil belum disahkan.</p></>}</section></main>;
}
