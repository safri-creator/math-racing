"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuditRow = {
  id: string;
  actor_id: string | null;
  event_id: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
};

type Profile = { id: string; full_name: string | null; email: string | null };
type EventItem = { id: string; title: string };

function readableType(row: AuditRow) {
  const details = row.details ?? {};
  const eventType = typeof details.event_type === "string" ? details.event_type : "";
  const map: Record<string, string> = {
    visibility_hidden: "Tab / halaman disembunyikan",
    window_blur: "Jendela kehilangan fokus",
    page_hidden: "Halaman tidak aktif",
    fullscreen_exit: "Keluar dari layar penuh",
    copy_attempt: "Percobaan menyalin",
    paste_attempt: "Percobaan menempel",
  };
  if (eventType) return map[eventType] ?? eventType.replaceAll("_", " ");
  const actionMap: Record<string, string> = {
    participant_joined: "Peserta bergabung",
    event_created: "Event dibuat",
    event_updated: "Event diperbarui",
    participant_answered: "Peserta menjawab",
  };
  return actionMap[row.action] ?? row.action.replaceAll("_", " ");
}

function severity(row: AuditRow) {
  const value = typeof row.details?.severity === "string" ? row.details.severity : "info";
  const map: Record<string, string> = { info: "Informasi", warning: "Peringatan", high: "Tinggi", critical: "Kritis" };
  return { label: map[value] ?? value, value };
}

export default function Audit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [events, setEvents] = useState<Map<string, EventItem>>(new Map());
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const sb = createClient();
    const { data, error: queryError } = await sb
      .from("activity_logs")
      .select("id,actor_id,event_id,action,details,created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (queryError) {
      setError(queryError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const logs = (data ?? []) as AuditRow[];
    setRows(logs);
    const actorIds = [...new Set(logs.map((r) => r.actor_id).filter((id): id is string => Boolean(id)))];
    const eventIds = [...new Set(logs.map((r) => r.event_id).filter((id): id is string => Boolean(id)))];

    const [profileResult, eventResult] = await Promise.all([
      actorIds.length
        ? sb.from("profiles").select("id,full_name,email").in("id", actorIds)
        : Promise.resolve({ data: [], error: null }),
      eventIds.length
        ? sb.from("events").select("id,title").in("id", eventIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profileResult.error) setError("Aktivitas dimuat, tetapi identitas pengguna tidak dapat dimuat: " + profileResult.error.message);
    if (eventResult.error) setError("Aktivitas dimuat, tetapi nama event tidak dapat dimuat: " + eventResult.error.message);
    setProfiles(new Map((profileResult.data ?? []).map((p) => [p.id, p as Profile])));
    setEvents(new Map((eventResult.data ?? []).map((e) => [e.id, e as EventItem])));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => filter === "all" ? rows : rows.filter((row) => filter === "security"
      ? row.action === "anti_cheat_signal"
      : row.action !== "anti_cheat_signal"),
    [rows, filter]
  );

  const securityCount = rows.filter((r) => r.action === "anti_cheat_signal").length;

  return (
    <section className="glass p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-racing text-2xl">AUDIT SISTEM</h1>
          <p className="mt-2 text-sm text-blue-100/60">Riwayat aktivitas, peserta, dan sinyal keamanan terbaru.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}
          className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs text-cyan-100 disabled:opacity-50">
          {loading ? "Memuat…" : "MUAT ULANG"}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-blue-300/15 bg-slate-950/30 p-3">
          <p className="text-xs text-blue-100/60">Catatan ditampilkan</p>
          <p className="mt-1 text-2xl font-bold">{rows.length}</p>
        </div>
        <div className="rounded-xl border border-blue-300/15 bg-slate-950/30 p-3">
          <p className="text-xs text-blue-100/60">Sinyal keamanan</p>
          <p className="mt-1 text-2xl font-bold">{securityCount}</p>
        </div>
        <div className="rounded-xl border border-blue-300/15 bg-slate-950/30 p-3">
          <p className="text-xs text-blue-100/60">Batas riwayat</p>
          <p className="mt-1 text-2xl font-bold">200 terbaru</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {[
          ["all", "Semua aktivitas"],
          ["security", "Keamanan / anti-cheat"],
          ["other", "Aktivitas lainnya"],
        ].map(([value, label]) => (
          <button key={value} type="button" onClick={() => setFilter(value)}
            className={filter === value
              ? "rounded-lg bg-blue-700 px-3 py-2 text-xs text-white"
              : "rounded-lg border border-blue-300/20 px-3 py-2 text-xs text-blue-100/70"}>
            {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="mt-3 rounded-lg bg-amber-950/40 p-3 text-sm text-amber-200">{error}</p>}

      <div className="mt-3">
        {loading ? (
          <p className="p-5 text-center text-sm text-blue-100/60">Memuat catatan audit…</p>
        ) : filtered.length === 0 ? (
          <p className="p-5 text-center text-sm text-blue-100/60">Tidak ada aktivitas pada filter ini.</p>
        ) : filtered.map((row) => {
          const actor = row.actor_id ? profiles.get(row.actor_id) : undefined;
          const event = row.event_id ? events.get(row.event_id) : undefined;
          const level = severity(row);
          const eventType = typeof row.details?.event_type === "string" ? row.details.event_type : null;
          return (
            <article key={row.id} className="border-b border-blue-300/15 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{readableType(row)}</p>
                  <p className="mt-1 text-xs text-blue-100/65">
                    {actor?.full_name || "Pengguna tidak diketahui"}
                    {actor?.email ? " · " + actor.email : ""}
                  </p>
                </div>
                <span className={
                  level.value === "critical" || level.value === "high"
                    ? "rounded-md bg-red-900/50 px-2 py-1 text-xs text-red-200"
                    : level.value === "warning"
                    ? "rounded-md bg-amber-900/50 px-2 py-1 text-xs text-amber-200"
                    : "rounded-md bg-slate-700/70 px-2 py-1 text-xs text-slate-200"
                }>{level.label}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-blue-100/55">
                <span>{new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Makassar" })} WITA</span>
                <span>Event: {event?.title || (row.event_id ? "Event tidak ditemukan" : "—")}</span>
                {eventType && <span>Kode aktivitas: {eventType}</span>}
              </div>
              {row.details && Object.keys(row.details).filter((key) => key !== "severity" && key !== "event_type").length > 0 && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950/40 p-2 text-[11px] text-blue-100/65">
                  {JSON.stringify(Object.fromEntries(Object.entries(row.details).filter(([key]) => key !== "severity" && key !== "event_type")), null, 2)}
                </pre>
              )}
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-blue-100/45">
        Menampilkan maksimal 200 catatan terbaru dari activity_logs. Riwayat yang lebih lama tetap tersimpan di database.
      </p>
    </section>
  );
}
