import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

type EventRow = {
  id: string;
  title: string;
  code: string;
  status: string;
  created_at: string;
  teacher_id: string;
};

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting: "Menunggu",
    active: "Berlangsung",
    running: "Berlangsung",
    paused: "Dijeda",
    finished: "Selesai",
    completed: "Selesai",
    cancelled: "Dibatalkan",
  };
  return labels[status] ?? status;
}

function statusClass(status: string) {
  if (["active", "running"].includes(status)) return "bg-emerald-900/50 text-emerald-200";
  if (status === "paused") return "bg-amber-900/50 text-amber-200";
  if (["finished", "completed"].includes(status)) return "bg-blue-900/50 text-blue-200";
  if (status === "cancelled") return "bg-red-900/50 text-red-200";
  return "bg-slate-700/70 text-slate-200";
}

export default async function AdminEvents() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await sb
    .from("events")
    .select("id,title,code,status,created_at,teacher_id")
    .order("created_at", { ascending: false })
    .limit(500);

  const events = (data ?? []) as EventRow[];
  const teacherIds = [...new Set(events.map((event) => event.teacher_id).filter(Boolean))];

  const [profileResult, questionResult, competitionResult] = await Promise.all([
    teacherIds.length
      ? sb.from("profiles").select("id,full_name,email").in("id", teacherIds)
      : Promise.resolve({ data: [], error: null }),
    events.length
      ? sb.from("event_questions").select("event_id")
      : Promise.resolve({ data: [], error: null }),
    events.length
      ? sb.from("competitions").select("id,event_id,status")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const profiles = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile]));
  const questionCounts = new Map<string, number>();
  for (const row of questionResult.data ?? []) {
    questionCounts.set(row.event_id, (questionCounts.get(row.event_id) ?? 0) + 1);
  }

  const competitionRows = competitionResult.data ?? [];
  const competitionCounts = new Map<string, number>();
  for (const row of competitionRows) {
    competitionCounts.set(row.event_id, (competitionCounts.get(row.event_id) ?? 0) + 1);
  }

  const competitionIds = competitionRows.map((row) => row.id);
  const participantResult = competitionIds.length
    ? await sb.from("competition_participants").select("competition_id")
    : { data: [], error: null };
  const participantCounts = new Map<string, number>();
  for (const row of participantResult.data ?? []) {
    participantCounts.set(row.competition_id, (participantCounts.get(row.competition_id) ?? 0) + 1);
  }
  const participantsByEvent = new Map<string, number>();
  for (const competition of competitionRows) {
    participantsByEvent.set(
      competition.event_id,
      (participantsByEvent.get(competition.event_id) ?? 0) + (participantCounts.get(competition.id) ?? 0)
    );
  }

  return (
    <section className="glass overflow-auto p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-racing text-2xl">SELURUH EVENT</h1>
          <p className="mt-2 text-sm text-blue-100/60">
            Pemantauan event seluruh guru, jumlah soal, sesi kompetisi, dan peserta.
          </p>
        </div>
        <span className="rounded-lg border border-blue-300/20 px-3 py-2 text-xs text-blue-100">
          TOTAL EVENT: {events.length}
        </span>
      </div>

      {error && <p role="alert" className="mt-3 text-red-300">{error.message}</p>}
      {profileResult.error && <p className="mt-3 text-amber-200">Nama guru tidak dapat dimuat: {profileResult.error.message}</p>}
      {questionResult.error && <p className="mt-3 text-amber-200">Jumlah soal belum dapat dimuat: {questionResult.error.message}</p>}
      {competitionResult.error && <p className="mt-3 text-amber-200">Data kompetisi belum dapat dimuat: {competitionResult.error.message}</p>}
      {participantResult.error && <p className="mt-3 text-amber-200">Jumlah peserta belum dapat dimuat: {participantResult.error.message}</p>}

      <table className="mt-4 w-full min-w-[1050px] text-left text-xs">
        <thead>
          <tr>
            {["Event", "Kode", "Status", "Guru", "Soal", "Sesi", "Peserta", "Dibuat"].map((label) => (
              <th key={label} className="p-2 text-blue-200">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.length === 0 ? (
            <tr><td colSpan={8} className="p-5 text-center text-blue-100/60">Belum ada event.</td></tr>
          ) : events.map((event) => {
            const teacher = profiles.get(event.teacher_id);
            return (
              <tr key={event.id} className="border-t border-blue-300/15">
                <td className="p-2 font-medium">{event.title}</td>
                <td className="p-2 font-mono tracking-wide">{event.code}</td>
                <td className="p-2">
                  <span className={`rounded-md px-2 py-1 ${statusClass(event.status)}`}>
                    {statusLabel(event.status)}
                  </span>
                </td>
                <td className="p-2">
                  <div>{teacher?.full_name || "Guru tidak ditemukan"}</div>
                  {teacher?.email && <div className="mt-1 text-[10px] text-blue-100/50">{teacher.email}</div>}
                </td>
                <td className="p-2 tabular-nums">{questionCounts.get(event.id) ?? 0}</td>
                <td className="p-2 tabular-nums">{competitionCounts.get(event.id) ?? 0}</td>
                <td className="p-2 tabular-nums">{participantsByEvent.get(event.id) ?? 0}</td>
                <td className="p-2 whitespace-nowrap">{new Date(event.created_at).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar" })}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-blue-100/50">
        Halaman ini bersifat pemantauan. Event tidak dapat dihapus dari daftar global ini.
      </p>
    </section>
  );
}
