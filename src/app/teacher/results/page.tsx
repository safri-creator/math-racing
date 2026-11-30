import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";

export default async function Results(){
 const sb=await createClient();const{data:{user}}=await sb.auth.getUser();if(!user)redirect("/login");
 const{data:events,error}=await sb.from("events").select("id,title,code,status,created_at").eq("teacher_id",user.id).order("created_at",{ascending:false});
 if(error)return <p className="text-red-300">{error.message}</p>;
 const eventIds=(events||[]).map(e=>e.id);
 const{data:comps,error:ce}=eventIds.length?await sb.from("competitions").select("id,event_id,title,status,result_locked_at,started_at,finished_at").in("event_id",eventIds).order("created_at",{ascending:false}):{data:[],error:null};
 if(ce)return <p className="text-red-300">{ce.message}</p>;
 const compIds=(comps||[]).map(c=>c.id);
 const{data:players,error:pe}=compIds.length?await sb.from("competition_participants").select("id,competition_id,display_name,score,correct_count,wrong_count,progress,status,finished_at,joined_at").in("competition_id",compIds):{data:[],error:null};
 if(pe)return <p className="text-red-300">{pe.message}</p>;
 const pids=(players||[]).map(p=>p.id);
 const{data:scores,error:se}=pids.length?await sb.from("scores").select("participant_id,final_rank,tie_break_ms,locked_at").in("participant_id",pids):{data:[],error:null};
 if(se)return <p className="text-red-300">{se.message}</p>;
 return <div className="space-y-5"><header><p className="stat-label">RACE RESULTS</p><h1 className="font-racing text-2xl">HASIL & PERINGKAT</h1><p className="mt-2 text-sm text-blue-100/60">Peringkat final mengikuti skor, jumlah benar, waktu respons server, lalu waktu finish. Hasil final hanya sah setelah dikunci guru.</p></header>
 {(events||[]).map(e=>{const ec=(comps||[]).filter(c=>c.event_id===e.id);return <section key={e.id} className="glass p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-racing">{e.title}</h2><p className="text-xs text-blue-200/60">Kode {e.code} · {e.status}</p></div><Link href={"/teacher/live?event="+e.id} className="text-xs text-cyan-300 underline">BUKA CONTROL ROOM</Link></div>
 {ec.map(c=>{const cp=(players||[]).filter(p=>p.competition_id===c.id).sort((a,b)=>{const sa=scores?.find(x=>x.participant_id===a.id),sb=scores?.find(x=>x.participant_id===b.id);return (sa?.final_rank??999999)-(sb?.final_rank??999999)||b.score-a.score||b.correct_count-a.correct_count||(sa?.tie_break_ms??999999999)-(sb?.tie_break_ms??999999999)});return <div key={c.id} className="mt-4 overflow-auto rounded-xl border border-blue-300/15"><div className="flex flex-wrap justify-between gap-2 bg-blue-950/50 p-3 text-xs"><b>{c.title}</b><span className={c.result_locked_at?"text-green-300":"text-amber-300"}>{c.result_locked_at?"HASIL DIKUNCI":c.status.toUpperCase()+" · BELUM FINAL"}</span></div><table className="w-full min-w-[650px] text-left text-xs"><thead><tr>{["Rank","Peserta","Skor","Benar","Salah","Progres","Status"].map(h=><th key={h} className="p-2 text-blue-200">{h}</th>)}</tr></thead><tbody>{cp.map((p,i)=><tr key={p.id} className="border-t border-blue-300/10"><td className="p-2 font-black text-amber-300">#{scores?.find(x=>x.participant_id===p.id)?.final_rank||i+1}</td><td className="p-2">{p.display_name}</td><td className="p-2 text-amber-300">{p.score}</td><td className="p-2 text-green-300">{p.correct_count}</td><td className="p-2 text-rose-300">{p.wrong_count}</td><td className="p-2">{Math.round(p.progress)}%</td><td className="p-2">{p.status}</td></tr>)}</tbody></table>{!cp.length&&<p className="p-3 text-xs text-blue-200/60">Belum ada peserta.</p>}</div>})}
 {!ec.length&&<p className="mt-3 text-sm text-blue-200/60">Belum ada kompetisi untuk event ini.</p>}</section>})}
 {!events?.length&&<p className="glass p-5 text-blue-200/60">Belum ada event.</p>}
 </div>;
}
