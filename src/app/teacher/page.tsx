import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Trophy, Users, Activity, BookOpen, Radio, FileSpreadsheet, Settings, PlusCircle } from "lucide-react";

export default async function TeacherHome() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await sb.from("profiles")
    .select("role,full_name")
    .eq("id", user.id)
    .single();
  if (!profile || !["teacher", "super_admin"].includes(profile.role)) {
    redirect(profile?.role === "student" ? "/student" : "/login");
  }

  const { data: events, error: eventError } = await sb.from("events")
    .select("id,title,status,code,class_name,created_at")
    .eq("teacher_id", user.id)
    .order("created_at", { ascending: false })
    .limit(8);
  if (eventError) throw new Error(eventError.message);

  const { data: allEvents, error: allEventsError } = await sb.from("events")
    .select("id,status")
    .eq("teacher_id", user.id);
  if (allEventsError) throw new Error(allEventsError.message);
  const eventIds = (allEvents || []).map((event) => event.id);
  const eventCount = eventIds.length;
  const { count: questionCount, error: questionError } = await sb.from("questions")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id);
  if (questionError) throw new Error(questionError.message);

  const { data: competitions, error: competitionError } = eventIds.length
    ? await sb.from("competitions").select("id,status").in("event_id", eventIds)
    : { data: [], error: null };
  if (competitionError) throw new Error(competitionError.message);
  const competitionIds = (competitions || []).map((competition) => competition.id);

  const { count: participantCount, error: participantError } = competitionIds.length
    ? await sb.from("competition_participants").select("id", { count: "exact", head: true }).in("competition_id", competitionIds)
    : { count: 0, error: null };
  if (participantError) throw new Error(participantError.message);

  const finishedCount = (competitions || []).filter((competition) => ["finished", "completed"].includes(competition.status)).length;
  const activeCount = (allEvents || []).filter((event) => ["active", "running", "waiting", "scheduled"].includes(event.status)).length;
  const stats = [
    { icon: Trophy, label: "EVENT SAYA", value: eventCount || 0, tone: "gold" },
    { icon: Users, label: "PESERTA", value: participantCount || 0, tone: "cyan" },
    { icon: BookOpen, label: "BANK SOAL", value: questionCount || 0, tone: "violet" },
    { icon: Activity, label: "SELESAI", value: finishedCount, tone: "green" },
  ];

  return (
    <div className="mr-dashboard space-y-6">
      <header className="mr-dashboard-heading">
        <div>
          <p className="stat-label">MATH RACING · TEACHER CONTROL ROOM</p>
          <h1 className="font-racing mt-2 text-xl font-black sm:text-2xl">DASHBOARD GURU</h1>
          <p className="mt-1 text-sm text-blue-100/65">Selamat datang, {profile.full_name || user.email}. Kelola kompetisi dan pantau pembalap secara langsung.</p>
        </div>
        <Link href="/teacher/events" className="neon-button neon-gold"><PlusCircle size={15}/> BUAT EVENT BARU</Link>
      </header>

      <section className="mr-dashboard-stats grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan statistik">
        {stats.map(({ icon: Icon, label, value, tone }) => (
          <article className={"stat-card mr-dashboard-stat " + tone} key={label}>
            <div className="mr-dashboard-stat-icon"><Icon size={21}/></div>
            <div><p className="stat-label">{label}</p><strong className="stat-value">{value}</strong></div>
          </article>
        ))}
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(260px,.8fr)]">
        <section className="glass min-w-0 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="stat-label">RACE SCHEDULE</p><h2 className="panel-title mt-1">EVENT TERDEKAT</h2></div>
            <Link href="/teacher/events" className="text-sm font-bold text-cyan-300">Semua event →</Link>
          </div>
          <div className="mt-4 grid gap-3">
            {(events || []).map((event) => (
              <article className="mr-event-row" key={event.id}>
                <div className="mr-event-trophy"><Trophy size={22}/></div>
                <div className="min-w-0 flex-1">
                  <b className="block truncate">{event.title}</b>
                  <p className="mt-1 text-xs text-blue-100/60">{event.class_name || "Semua kelas"} · Kode: <strong className="text-amber-300">{event.code}</strong></p>
                </div>
                <span className={"mr-event-status " + event.status}>{event.status}</span>
                <Link href={"/teacher/live?event=" + event.id} className="mr-event-open"><Radio size={14}/> LIVE</Link>
              </article>
            ))}
            {!events?.length && <div className="mr-empty-state"><Trophy size={30}/><b>Belum ada event balapan</b><p>Buat event pertama dan siapkan soal untuk para pembalap.</p><Link href="/teacher/events" className="neon-button neon-gold">BUAT EVENT</Link></div>}
          </div>
        </section>

        <section className="glass p-4 sm:p-5">
          <p className="stat-label">QUICK ACCESS</p><h2 className="panel-title mt-1">MENU UTAMA</h2>
          <div className="mr-quick-grid mt-4">
            <Link href="/teacher/events"><Trophy/><b>Buat Event</b><small>{activeCount} event aktif</small></Link>
            <Link href="/teacher/questions"><BookOpen/><b>Bank Soal</b><small>Kelola pertanyaan</small></Link>
            <Link href="/teacher/live"><Radio/><b>Live Race</b><small>Control room</small></Link>
            <Link href="/teacher/students"><Users/><b>Peserta</b><small>Kelola pembalap</small></Link>
            <Link href="/teacher/reports"><FileSpreadsheet/><b>Laporan</b><small>Excel dan PDF</small></Link>
            <Link href="/teacher/settings"><Settings/><b>Pengaturan</b><small>Akun guru</small></Link>
          </div>
        </section>
      </div>
    </div>
  );
}
