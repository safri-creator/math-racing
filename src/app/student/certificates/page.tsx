"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import DownloadCertificate from "@/components/certificates/DownloadCertificate";

export default function StudentCertificates(){
 const [certs,setCerts]=useState<any[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{(async()=>{const sb=createClient();const{data:{user}}=await sb.auth.getUser();if(!user)return;
  const{data:p,error:pe}=await sb.from("competition_participants").select("id,display_name,competition_id").eq("student_id",user.id);
  if(pe)throw pe;const ids=(p||[]).map(x=>x.id);if(!ids.length){setCerts([]);return;}
  const{data:c,error:ce}=await sb.from("certificates").select("id,certificate_no,kind,qr_payload,issued_at,participant_id").in("participant_id",ids).order("issued_at",{ascending:false});
  if(ce)throw ce;const{data:scores}=await sb.from("scores").select("participant_id,final_rank").in("participant_id",ids);
  const cids=Array.from(new Set((p||[]).map(x=>x.competition_id)));
  const{data:comps}=await sb.from("competitions").select("id,title,event_id").in("id",cids);
  const eids=Array.from(new Set((comps||[]).map(x=>x.event_id)));
  const{data:events}=eids.length?await sb.from("events").select("id,title").in("id",eids):{data:[]};
  setCerts((c||[]).map(x=>{const person=p?.find(z=>z.id===x.participant_id);const comp=comps?.find(z=>z.id===person?.competition_id);return{...x,student_name:person?.display_name,event_title:events?.find(z=>z.id===comp?.event_id)?.title,rank:scores?.find(z=>z.participant_id===x.participant_id)?.final_rank||null};}));
 })().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 return <section className="glass space-y-4 p-5"><p className="stat-label">MY AWARDS</p><h1 className="font-racing text-2xl">SERTIFIKAT SAYA</h1>{error&&<p className="text-red-300">{error}</p>}{loading&&<p className="text-blue-200/60">Memuat sertifikat…</p>}<div className="grid gap-3">{certs.map(c=><article key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-300/15 p-4"><div><b>{c.event_title||"Kompetisi MATH RACING"}</b><p className="text-xs text-blue-200/60">{c.certificate_no} · {c.kind}</p></div><DownloadCertificate certificate={c}/></article>)}{!loading&&!certs.length&&!error&&<p className="text-sm text-blue-200/60">Sertifikat belum tersedia. Sertifikat akan muncul setelah guru mengesahkan hasil.</p>}</div></section>;
}