"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Activity, Flag, Gauge, Pause, Play, RefreshCw, ShieldAlert, Trophy, Users, XCircle, CheckCircle2, Maximize2, Minimize2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NeonButton } from "@/components/ui/NeonButton";

const RacingScene = dynamic(() => import("@/components/racing/RacingScene"), {
  ssr: false,
  loading: () => <div className="grid h-full min-h-[420px] place-items-center font-racing text-cyan-300">MEMUAT ARENA 3D…</div>,
});

type Participant = {
  id: string;
  student_id: string;
  display_name: string;
  score: number;
  progress: number;
  correct_count: number;
  wrong_count: number;
  status: string;
  tie_break_ms?: number;
  final_rank?: number | null;
  finished_at?: string | null;
};

const colors = ["#ff315a", "#21b8ff", "#ffd13b", "#a45cff", "#55ed9a", "#ff8c36", "#3de1d1"];

export default function LivePageClient() {
  const params = useSearchParams();
  const router = useRouter();
  const eventId = params.get("event");
  const sb = useMemo(() => createClient(), []);
  const [availableEvents, setAvailableEvents] = useState<any[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [event, setEvent] = useState<any>(null);
  const [competition, setCompetition] = useState<any>(null);
  const [players, setPlayers] = useState<Participant[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const liveRoot = useRef<HTMLElement>(null);
  const [theaterMode, setTheaterMode] = useState(false);

  async function load() {
    if (!eventId) return;
    const { data: e, error: eventError } = await sb.from("events").select("*").eq("id", eventId).single();
    if (eventError) throw eventError;
    const { data: c, error: competitionError } = await sb.from("competitions").select("*").eq("event_id", eventId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (competitionError) throw competitionError;
    setEvent(e);
    setCompetition(c);
    if (!c) {
      setPlayers([]);
      setLogs([]);
      return;
    }
    const [{ data: p, error: participantError }, { data: l, error: logError }, {data:scores,error:scoreError}] = await Promise.all([
      sb.from("competition_participants").select("*").eq("competition_id", c.id),
      sb.from("anti_cheat_logs").select("*").eq("competition_id", c.id).order("created_at", { ascending: false }).limit(20),
      sb.from("scores").select("participant_id,tie_break_ms,final_rank").eq("competition_id",c.id),
    ]);
    if (participantError) throw participantError;
    if (logError) throw logError;
    if (scoreError) throw scoreError;
    const enriched=(p||[]).map((player:any)=>({...player,...(scores||[]).find((score:any)=>score.participant_id===player.id)}));
    setPlayers(enriched as Participant[]);
    setLogs((l||[]).map((log:any)=>({...log,display_name:enriched.find((player:any)=>player.id===log.participant_id)?.display_name||"Peserta"})));
    setError("");
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      setEventsLoading(true);
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Sesi guru tidak ditemukan. Silakan login kembali.");
      const { data, error } = await sb.from("events")
        .select("id,title,code,status,class_name,created_at")
        .eq("teacher_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (!alive) return;
      setAvailableEvents(data || []);
      if (!eventId && data?.[0]) router.replace("/teacher/live?event=" + data[0].id);
      setEventsLoading(false);
    })().catch((e) => {
      if (!alive) return;
      setError(e instanceof Error ? e.message : "Daftar event gagal dimuat.");
      setEventsLoading(false);
    });
    return () => { alive = false; };
  }, [eventId, router, sb]);

  useEffect(() => {
    load().catch((e) => setError(e.message || "Gagal memuat kompetisi."));
    if (!eventId) return;
    const channel = sb.channel(`math-racing-live-${eventId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "competition_participants" }, () => load().catch((e) => setError(e.message)))
      .on("postgres_changes", { event: "*", schema: "public", table: "anti_cheat_logs" }, () => load().catch((e) => setError(e.message)))
      .subscribe();
    const poll = window.setInterval(() => load().catch(() => {}), 4000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      sb.removeChannel(channel);
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [eventId, sb]);

  useEffect(() => {
    const onFullscreen = () => setTheaterMode(document.fullscreenElement === liveRoot.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  async function toggleTheater() {
    try {
      if (document.fullscreenElement === liveRoot.current) await document.exitFullscreen();
      else if (liveRoot.current?.requestFullscreen) await liveRoot.current.requestFullscreen();
      else setError("Browser ini belum mendukung fullscreen.");
    } catch { setError("Fullscreen tidak dapat dibuka. Izinkan mode layar penuh pada browser."); }
  }

  async function start() {
    if (!competition?.id) return setError("Buat kompetisi dari halaman Event Balapan terlebih dahulu.");
    setBusy(true); setError("");
    const { error } = await sb.rpc("start_v2_competition", { p_competition_id: competition.id });
    setBusy(false);
    if (error) setError(error.message); else await load();
  }

  async function control(action: "pause" | "resume" | "finish") {
    if (!competition?.id) return;
    if (action === "finish" && !window.confirm("Selesaikan balapan sekarang?")) return;
    setBusy(true); setError("");
    const { error } = await sb.rpc("control_v2_competition", { p_competition_id: competition.id, p_action: action });
    setBusy(false);
    if (error) setError(error.message); else await load();
  }

  async function review(p: Participant, action: "disqualify" | "restore") {
    const reason = window.prompt(action === "disqualify" ? "Alasan diskualifikasi:" : "Alasan pemulihan peserta:");
    if (reason === null || !reason.trim()) return;
    setBusy(true); setError("");
    const { error } = await sb.rpc("review_v2_participant", { p_participant_id: p.id, p_action: action, p_reason: reason.trim() });
    setBusy(false);
    if (error) setError(error.message); else await load();
  }

  async function lockResults() {
    if (!competition?.id || !window.confirm("Sahkan dan kunci hasil final? Peringkat tidak akan berubah lagi.")) return;
    setBusy(true); setError("");
    const { error } = await sb.rpc("lock_v2_results", { p_competition_id: competition.id });
    setBusy(false);
    if (error) setError(error.message); else await load();
  }

  const rank = [...players].sort((a, b) => (a.final_rank??999999)-(b.final_rank??999999) || b.score - a.score || b.correct_count - a.correct_count || (a.tie_break_ms??Number.MAX_SAFE_INTEGER)-(b.tie_break_ms??Number.MAX_SAFE_INTEGER) || (a.finished_at?new Date(a.finished_at).getTime():Number.MAX_SAFE_INTEGER)-(b.finished_at?new Date(b.finished_at).getTime():Number.MAX_SAFE_INTEGER));
  const correct = players.reduce((n, p) => n + p.correct_count, 0);
  const wrong = players.reduce((n, p) => n + p.wrong_count, 0);
  const pausedNow = competition?.status === "paused" && competition?.paused_at
    ? Math.max(0, now - new Date(competition.paused_at).getTime()) : 0;
  const elapsedActive = competition?.started_at
    ? Math.max(0, now - new Date(competition.started_at).getTime() - (Number(competition.paused_total_seconds)||0)*1000 - pausedNow) : 0;
  const remaining = competition?.started_at && event?.duration_minutes
    ? Math.max(0, event.duration_minutes * 60 - Math.floor(elapsedActive / 1000))
    : event?.duration_minutes ? event.duration_minutes * 60 : 0;

  return <main ref={liveRoot} className={"mr-live space-y-3 " + (theaterMode ? "mr-live-theater" : "")}>
    <header className="mr-live-head">
      <div className="flex items-center gap-3"><div className="mr-live-logo">🏁</div><div><p className="mr-kicker">MATH RACING · CONTROL ROOM</p><h1 className="font-racing text-lg md:text-2xl">Dashboard Guru — Live Race</h1></div></div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Pilih event untuk dipantau" className="input-neon max-w-xs" value={eventId || ""} onChange={(e) => { if (e.target.value) router.push("/teacher/live?event=" + e.target.value); }}>
          <option value="">{eventsLoading ? "Memuat event…" : "Pilih event"}</option>
          {availableEvents.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.code}</option>)}
        </select>
        <span className="mr-meta">🏆 {event?.title || "Pilih Event"}</span>
        <span className="mr-meta">♟ {event?.class_name || "Semua Kelas"}</span>
        <span className={"mr-live-pill " + (competition?.status === "active" ? "active" : "")}>● {competition?.status === "active" ? "LIVE" : competition?.status?.toUpperCase() || "MENUNGGU"}</span><button type="button" className="mr-theater-toggle" onClick={toggleTheater}>{theaterMode ? <><Minimize2 size={15}/> KELUAR FULLSCREEN</> : <><Maximize2 size={15}/> MODE SIARAN LIVE</>}</button>
      </div>
    </header>

    {error && <div className="mr-error"><ShieldAlert size={17}/><span>{error}</span></div>}
    {!eventId && <section className="mr-neon-panel grid justify-items-center gap-3 p-8 text-center">
      <Trophy size={38} className="text-amber-300"/>
      <h2 className="font-racing text-lg">PILIH EVENT BALAPAN</h2>
      <p className="max-w-lg text-sm text-blue-100/65">{eventsLoading ? "Memuat daftar event milik Anda…" : availableEvents.length ? "Pilih event pada menu di atas untuk membuka control room." : "Anda belum memiliki event. Buat event terlebih dahulu untuk memulai pemantauan."}</p>
      {!eventsLoading && !availableEvents.length && <a href="/teacher/events" className="neon-button neon-gold">＋ BUAT EVENT BARU</a>}
    </section>}

    <section className="mr-stat-strip">
      <div><small>◷ WAKTU RACE</small><b className="text-amber-300">{String(Math.floor(remaining / 60)).padStart(2,"0")}:{String(remaining % 60).padStart(2,"0")}</b></div>
      <div><small><CheckCircle2/> JAWABAN BENAR</small><b className="text-green-400">{correct}</b></div>
      <div><small><XCircle/> JAWABAN SALAH</small><b className="text-rose-400">{wrong}</b></div>
      <div><small><Flag/> PROGRES RATA-RATA</small><b className="text-cyan-300">{players.length ? Math.round(players.reduce((n,p)=>n+Number(p.progress||0),0)/players.length) : 0}%</b></div>
      <div><small><Users/> PESERTA</small><b>{players.length}</b></div>
    </section>

    <section className="mr-teacher-grid">
      <div className="space-y-3">
        <article className="mr-neon-panel">
          <div className="mr-section-head"><h2>🏍️ ARENA BALAPAN 3D</h2><span>{players.length} PEMBALAP · 5 JALUR</span></div>
          <div className="mr-teacher-arena"><RacingScene riders={rank.map((p,i)=>({id:p.id,name:p.display_name,progress:Number(p.progress)||0,color:colors[i%colors.length],lane:i%5,row:Math.floor(i/5),rank:i+1,fallen:p.status==="disqualified"}))}/><div className="mr-broadcast-overlay"><div className="mr-broadcast-live"><i/> LIVE RACE · {players.length} PEMBALAP</div><div className="mr-broadcast-leaders">{rank.slice(0,5).map((p,i)=><div key={p.id}><b>{i+1}</b><span>{p.display_name}</span><strong>{Math.round(p.progress||0)}%</strong></div>)}</div></div></div>
          <div className="mr-arena-foot"><span>⚡ Posisi berdasarkan skor server</span><span>🏁 FINISH LINE</span><span>🛡️ SERVER VALIDATION</span></div>
        </article>
        <article className="mr-neon-panel">
          <div className="mr-section-head"><h2>👥 DAFTAR SELURUH PESERTA ({players.length})</h2><button onClick={()=>load()} className="mr-refresh"><RefreshCw size={13}/> REFRESH</button></div>
          <div className="overflow-auto"><table className="mr-table"><thead><tr><th>No</th><th>Nama Peserta</th><th>Status</th><th>Skor</th><th>Benar</th><th>Salah</th><th>Progres</th><th>Tindakan</th></tr></thead><tbody>
            {rank.map((p,i)=><tr key={p.id}><td>{i+1}</td><td><b>{p.display_name}</b><small>{p.student_id.slice(0,8)}</small></td><td><span className={"mr-status " + p.status}>{p.status}</span></td><td className="text-amber-300 font-bold">{p.score}</td><td className="text-green-300">{p.correct_count}</td><td className="text-rose-300">{p.wrong_count}</td><td><div className="mr-progress"><i style={{width:String(Math.min(100,Math.max(0,Number(p.progress)||0)))+"%"}}/></div>{Math.round(p.progress)}%</td><td>{p.status==="disqualified"?<button className="mr-action restore" disabled={busy} onClick={()=>review(p,"restore")}>Pulihkan</button>:p.status!=="finished"&&<button className="mr-action danger" disabled={busy} onClick={()=>review(p,"disqualify")}>Diskualifikasi</button>}</td></tr>)}
          </tbody></table>{!rank.length&&<p className="p-5 text-center text-blue-200/60">Menunggu pembalap bergabung…</p>}</div>
        </article>
      </div>

      <aside className="space-y-3">
        <article className="mr-neon-panel">
          <div className="mr-section-head"><h2>🏆 PERINGKAT LIVE</h2><span>TOP 10</span></div>
          {rank.slice(0,10).map((p,i)=><div className="mr-rank-row" key={p.id}><b className="mr-rank-no">{i+1}</b><span>{p.display_name}<small>{p.status==="playing"?"● BERMAIN":p.status.toUpperCase()}</small></span><strong>{p.score} PTS</strong><div className="mr-progress"><i style={{width:String(Math.min(100,Math.max(0,Number(p.progress)||0)))+"%"}}/></div></div>)}
          {!rank.length&&<p className="text-xs text-blue-200/60">Peringkat muncul saat peserta bergabung.</p>}
        </article>

        <article className="mr-neon-panel">
          <div className="mr-section-head"><h2>🔔 MONITORING & KEJADIAN</h2><span>{logs.length} LOG</span></div>
          {logs.slice(0,8).map((log)=><div className="mr-incident" key={log.id}><Activity size={14}/><div><b>{log.display_name} · {log.event_type}</b><small>{new Date(log.created_at).toLocaleTimeString("id-ID")}</small></div></div>)}
          {!logs.length&&<p className="text-xs text-blue-200/60">Belum ada kejadian tercatat.</p>}
        </article>

        <article className="mr-neon-panel">
          <div className="mr-section-head"><h2>🎮 KONTROL BALAPAN</h2><span>{competition?.status?.toUpperCase()||"—"}</span></div>
          <div className="mr-control-grid">
            {competition?.status==="waiting"&&<NeonButton tone="green" disabled={busy} onClick={start}><Play size={15}/> MULAI</NeonButton>}
            {competition?.status==="active"&&<NeonButton tone="gold" disabled={busy} onClick={()=>control("pause")}><Pause size={15}/> JEDA</NeonButton>}
            {competition?.status==="paused"&&<NeonButton tone="green" disabled={busy} onClick={()=>control("resume")}><Play size={15}/> LANJUTKAN</NeonButton>}
            {["active","paused"].includes(competition?.status)&&<NeonButton tone="red" disabled={busy} onClick={()=>control("finish")}>■ SELESAI</NeonButton>}
            {competition?.status==="finished"&&!competition?.result_locked_at&&<NeonButton tone="gold" disabled={busy} onClick={lockResults}>🔒 SAHKAN HASIL</NeonButton>}
            <NeonButton tone="blue" disabled={busy} onClick={()=>load()}><RefreshCw size={14}/> MUAT ULANG</NeonButton>
          </div>
          {competition?.result_locked_at&&<p className="mt-2 text-xs text-green-300">✓ Hasil final telah disahkan dan dikunci.</p>}
        </article>
      </aside>
    </section>
  </main>;
}
