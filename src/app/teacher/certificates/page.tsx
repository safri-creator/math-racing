"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {NeonButton} from "@/components/ui/NeonButton";
import DownloadCertificate from "@/components/certificates/DownloadCertificate";

export default function TeacherCertificates(){
 const [events,setEvents]=useState<any[]>([]),[eventId,setEventId]=useState(""),[competition,setCompetition]=useState<any>(null),[certs,setCerts]=useState<any[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){
  const sb=createClient();
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  const {data:e,error:ee}=await sb.from("events").select("id,title,status").eq("teacher_id",user.id).order("created_at",{ascending:false});
  if(ee)throw ee;setEvents(e||[]);
  const target=eventId||(e||[])[0]?.id;if(!target)return;
  if(!eventId)setEventId(target);
  const {data:c,error:ce}=await sb.from("competitions").select("id,title,status,result_locked_at").eq("event_id",target).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(ce)throw ce;setCompetition(c);
  if(!c){setCerts([]);return;}
  const {data:p,error:pe}=await sb.from("competition_participants").select("id,display_name,score,correct_count,wrong_count,status").eq("competition_id",c.id).neq("status","disqualified");
  if(pe)throw pe;
  const ids=(p||[]).map(x=>x.id);
  if(!ids.length){setCerts([]);return;}
  const {data:cs,error:ce2}=await sb.from("certificates").select("id,certificate_no,kind,qr_payload,issued_at,participant_id").in("participant_id",ids).order("issued_at",{ascending:false});
  if(ce2)throw ce2;
  const{data:scores}=await sb.from("scores").select("participant_id,final_rank").in("participant_id",ids);
  setCerts((cs||[]).map(x=>({...x,student_name:p?.find(z=>z.id===x.participant_id)?.display_name,event_title:(e||[]).find(z=>z.id===target)?.title,rank:scores?.find(z=>z.participant_id===x.participant_id)?.final_rank||null})));
 }
 useEffect(()=>{load().catch(e=>setError(e.message));},[]);
 useEffect(()=>{if(eventId)load().catch(e=>setError(e.message));},[eventId]);
 async function issue(){if(!competition?.id)return; const sb=createClient(); if(!confirm("Terbitkan sertifikat untuk seluruh peserta yang tidak didiskualifikasi?"))return;setBusy(true);setError("");setNotice("");const{data,error}=await sb.rpc("issue_v2_certificates",{p_competition_id:competition.id});setBusy(false);if(error)setError(error.message);else{setNotice("Sertifikat diterbitkan: "+data.issued);await load();}}
 return <section className="glass space-y-5 p-5"><div><p className="stat-label">AWARD CENTER</p><h1 className="font-racing text-2xl">SERTIFIKAT DIGITAL</h1><p className="mt-2 text-sm text-blue-100/60">Terbitkan setelah hasil kompetisi dikunci. Setiap sertifikat memiliki nomor unik dan QR verifikasi.</p></div>
 <select className="input-neon max-w-xl" value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Pilih event</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select>
 {competition&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-300/20 p-4"><div><b>{competition.title}</b><p className="text-xs text-blue-200/60">Status: {competition.status} · {competition.result_locked_at?"Hasil sudah dikunci":"Hasil belum disahkan"}</p></div><NeonButton tone="gold" disabled={busy||!competition.result_locked_at} onClick={issue}>{busy?"MENERBITKAN…":"TERBITKAN SERTIFIKAT"}</NeonButton></div>}
 {notice&&<p className="text-green-300">{notice}</p>}{error&&<p className="text-red-300">{error}</p>}
 <div className="grid gap-3">{certs.map(c=><article key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-300/15 p-4"><div><b>{c.student_name}</b><p className="text-xs text-blue-200/60">{c.certificate_no} · {c.kind}</p></div><DownloadCertificate certificate={c}/></article>)}{!certs.length&&<p className="text-sm text-blue-200/60">Belum ada sertifikat untuk event ini.</p>}</div>
 </section>;
}