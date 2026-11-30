"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Clock3, Flag, Gauge, Trophy, Zap, CheckCircle2, XCircle, Wifi, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NeonButton } from "@/components/ui/NeonButton";

const RacingScene = dynamic(() => import("@/components/racing/RacingScene"), { ssr:false, loading:()=> <div className="grid h-full min-h-[280px] place-items-center font-racing text-cyan-300">MENYIAPKAN MESIN…</div> });
const tiers = [
  {key:"turbo",title:"🚀 TURBO",sub:"MUDAH",tone:"green" as const},
  {key:"atraksi",title:"🏍️ ATRAKSI",sub:"SEDANG",tone:"gold" as const},
  {key:"kecepatan",title:"🏁 KECEPATAN",sub:"HOTS",tone:"blue" as const},
];

export default function StudentRacePage() {
  const params=useParams<{eventId:string}>(); const router=useRouter(); const sb=useMemo(()=>createClient(),[]);
  const [session,setSession]=useState<any>(null),[event,setEvent]=useState<any>(null),[competition,setCompetition]=useState<any>(null),[player,setPlayer]=useState<any>(null),[rank,setRank]=useState<any[]>([]);
  const [question,setQuestion]=useState<any>(null),[difficulty,setDifficulty]=useState("turbo"),[timeLeft,setTimeLeft]=useState(0),[raceLeft,setRaceLeft]=useState(0),[message,setMessage]=useState("Memuat data pembalap…"),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState<any>(null),[questionNo,setQuestionNo]=useState(0),[totalQuestions,setTotalQuestions]=useState(0);

  useEffect(()=>{let cancelled=false;(async()=>{
    const {data:{user}}=await sb.auth.getUser();if(!user){router.replace("/login");return;}
    const {data:e,error:ee}=await sb.from("events").select("*").eq("id",params.eventId).single();if(ee){setMessage(ee.message);return;}
    const {data:c,error:ce}=await sb.from("competitions").select("*").eq("event_id",e.id).order("created_at",{ascending:false}).limit(1).maybeSingle();if(ce){setMessage(ce.message);return;}
    if(!c){setMessage("Kompetisi belum dibuka. Kembali ke daftar event.");setEvent(e);return;}
    const {data:joined,error:je}=await sb.rpc("join_v2_competition",{p_event_code:e.code});if(je){setMessage(je.message);return;}
    if(cancelled)return;
    const state={event_id:e.id,competition_id:joined.competition_id,participant_id:joined.participant_id};setSession(state);setEvent(e);setCompetition({...c,id:joined.competition_id,status:joined.competition_status});
    const {data:p}=await sb.from("competition_participants").select("*").eq("id",joined.participant_id).single();setPlayer(p);
    const {data:r}=await sb.from("competition_participants").select("id,display_name,progress,score,correct_count,status").eq("competition_id",joined.competition_id).order("score",{ascending:false}).limit(10);setRank(r||[]);
    setMessage(joined.competition_status==="active"?"Pilih kategori soal untuk mulai balapan!":"Menunggu guru memulai kompetisi.");
    })().catch(e=>setMessage(e.message||"Gagal memuat balapan."));return()=>{cancelled=true}},[params.eventId]);
  useEffect(()=>{if(!session||!competition)return;const channel=sb.channel("student-live-"+competition.id).on("postgres_changes",{event:"*",schema:"public",table:"competition_participants",filter:`competition_id=eq.${competition.id}`},async()=>{const[{data:p},{data:r},{data:c}]=await Promise.all([sb.from("competition_participants").select("*").eq("id",session.participant_id).single(),sb.from("competition_participants").select("id,display_name,progress,score,correct_count,status").eq("competition_id",competition.id).order("score",{ascending:false}).limit(10),sb.from("competitions").select("*").eq("id",competition.id).single()]);if(p)setPlayer(p);if(r)setRank(r);if(c)setCompetition(c);}).subscribe();const poll=window.setInterval(async()=>{const{data:p}=await sb.from("competition_participants").select("*").eq("id",session.participant_id).single();if(p)setPlayer(p);const{data:c}=await sb.from("competitions").select("*").eq("id",competition.id).single();if(c)setCompetition(c);},4000);return()=>{sb.removeChannel(channel);window.clearInterval(poll)}},[session,competition?.id]);
  useEffect(()=>{if(!competition?.started_at||!event)return;const tick=()=>setRaceLeft(Math.max(0,event.duration_minutes*60-Math.floor((Date.now()-new Date(competition.started_at).getTime())/1000)));tick();const id=window.setInterval(tick,1000);return()=>window.clearInterval(id)},[competition?.started_at,event?.duration_minutes]);

  async function getQuestion(level:string){if(!session||busy||competition?.status!=="active")return;setBusy(true);setMessage("");setFeedback(null);setDifficulty(level);try{const{data,error}=await sb.rpc("get_v2_question",{p_participant_id:session.participant_id,p_difficulty:level});if(error)throw error;if(data.finished){setQuestion(null);setMessage("🏁 FINISH! Semua tantangan selesai.");return;}if(data.available===false){setQuestion(null);setMessage(data.message||"Tidak ada soal pada kategori ini.");return;}setQuestion(data.question);setQuestionNo(data.question_number||0);setTotalQuestions(data.total_questions||0);setTimeLeft(Number(data.time_left_seconds)||30);setMessage("Pilih jawaban yang paling tepat!");}catch(e){setMessage(e instanceof Error?e.message:"Soal gagal dimuat.");}finally{setBusy(false)}}
  useEffect(()=>{if(!question)return;const tick=()=>setTimeLeft(Math.max(0,Math.ceil((new Date(question.deadline_at||Date.now()+timeLeft*1000).getTime()-Date.now())/1000)));const id=window.setInterval(tick,250);return()=>window.clearInterval(id)},[question]);
  async function answer(index:number){if(!question||!session||busy)return;setBusy(true);try{const{data,error}=await sb.rpc("submit_v2_answer",{p_participant_id:session.participant_id,p_question_id:question.id,p_selected_index:index,p_elapsed_ms:0});if(error)throw error;setFeedback(data);setPlayer((p:any)=>({...p,score:data.score,correct_count:data.correct_count,wrong_count:data.wrong_count,progress:data.progress,status:data.finished?"finished":p.status}));setQuestion(null);setMessage(data.correct?"BENAR! MOTOR MELAJU! ⚡":data.timed_out?"WAKTU HABIS!":"BELUM TEPAT. COBA LAGI!");if(data.finished)setMessage("🏁 FINISH! HASIL MENUNGGU PENGESAHAN GURU.");}catch(e){setMessage(e instanceof Error?e.message:"Jawaban tidak dapat dikirim.");}finally{setBusy(false)}}
  const sorted=rank.slice().sort((a,b)=>b.score-a.score||b.correct_count-a.correct_count);const riders=sorted.map((p,i)=>({id:p.id,name:p.display_name,progress:Number(p.progress)||0,color:["#ff315a","#21b8ff","#ffd13b","#a45cff","#55ed9a"][i%5],lane:i%2===0?-1:1}));
  return <main className="mr-game">
    <header className="mr-game-head"><div className="mr-logo">🏁 MATH <b>RACING</b><small>KOMPETISI MATEMATIKA</small></div><div className="mr-game-stat"><small><Clock3/> DURASI RACE</small><b>{String(Math.floor(raceLeft/60)).padStart(2,"0")}:{String(raceLeft%60).padStart(2,"0")}</b></div><div className="mr-game-stat good"><small><CheckCircle2/> BENAR</small><b>{player?.correct_count||0}</b></div><div className="mr-game-stat bad"><small><XCircle/> SALAH</small><b>{player?.wrong_count||0}</b></div><div className="mr-game-stat"><small><Flag/> PROGRES</small><b>{Math.round(player?.progress||0)}%</b></div></header>
    <div className="mr-game-grid">
      <aside className="mr-game-rank"><h2>🏆 POSISI LIVE</h2>{sorted.slice(0,10).map((p,i)=><div key={p.id} className="mr-game-rank-row"><b>{i+1}</b><span>{p.display_name}<small>{p.score} POIN</small></span><strong>{Math.round(p.progress||0)}%</strong></div>)}<div className="mr-own-rider"><small>PEMBALAP SAYA</small><b>{player?.display_name||"Memuat…"}</b><strong>{Math.round(player?.progress||0)}%</strong><span>{player?.score||0} POIN</span></div></aside>
      <section className="mr-game-center"><div className="mr-game-title"><div><small>NEON MATH RACING ARENA</small><h1>{event?.title||"ARENA BALAP"}</h1></div><span className={`mr-live-pill ${competition?.status==="active"?"active":""}`}>{competition?.status==="active"?"● LIVE":competition?.status?.toUpperCase()||"MENUNGGU"}</span></div><div className="mr-game-scene"><RacingScene riders={riders}/></div><div className="mr-game-boost"><div><Gauge/><b>{Math.round(80+Number(player?.progress||0)*.4)} <small>KM/J</small></b></div><div className="mr-boost-bar"><span style={{width:`${Math.min(100,player?.progress||0)}%`}}/></div><small><Zap/> BOOST TERISI</small></div><div className="mr-game-levels">{tiers.map(t=><button key={t.key} disabled={!competition||competition.status!=="active"||busy||player?.status!=="playing"} onClick={()=>getQuestion(t.key)} className={`mr-level ${t.key} ${difficulty===t.key?"selected":""}`}><b>{t.title}</b><small>{t.sub}</small></button>)}</div></section>
      <aside className="mr-question-side"><div className="mr-question-head"><h2>PILIH TINGKAT SOAL</h2><span>⏱ {question?timeLeft+"s":"—"}</span></div>{question?<><div className={`mr-question-type ${question.difficulty}`}>{question.difficulty?.toUpperCase()} · {question.category}</div><div className="mr-question-card"><small>SOAL {questionNo}{totalQuestions?"/"+totalQuestions:""}</small><p>{question.prompt}</p>{question.prompt_image&&<img src={question.prompt_image} alt="Ilustrasi soal" className="my-3 max-h-40 rounded-lg object-contain"/>}<div className="grid grid-cols-2 gap-2">{question.choices.map((choice:string,i:number)=><button key={i} disabled={busy} onClick={()=>answer(i)}>{String.fromCharCode(65+i)}. {choice}</button>)}</div></div></>:<div className="mr-question-empty"><Zap size={34}/><b>{message}</b><p>Pilih TURBO, ATRAKSI, atau KECEPATAN. Soal dan timer disiapkan oleh server.</p><div>{tiers.map(t=><NeonButton key={t.key} tone={t.tone} disabled={!competition||competition.status!=="active"||busy||player?.status!=="playing"} onClick={()=>getQuestion(t.key)}>{t.title}</NeonButton>)}</div></div>}
        {feedback&&<div className="mr-answer-result"><b>{feedback.correct?"✓ JAWABAN BENAR":"✕ JAWABAN SALAH"}</b><span>+{feedback.points_awarded} poin · Total {feedback.score}</span></div>}
        <div className="mr-game-status"><ShieldCheck size={14}/> Skor dan waktu divalidasi server · <Wifi size={14}/> Online</div>
      </aside>
    </div>
  </main>;
}
