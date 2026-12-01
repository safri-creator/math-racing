"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  created_at: string;
};

export default function AdminUsers() {
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const sb = createClient();
    const [{ data: authData }, { data, error: queryError }] = await Promise.all([
      sb.auth.getUser(),
      sb.from("profiles")
        .select("id,email,full_name,role,created_at")
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    setCurrentUserId(authData.user?.id ?? null);
    if (queryError) {
      setError(queryError.message);
      setUsers([]);
    } else {
      // Deduplicate defensively by immutable profile ID; do not collapse different accounts by name.
      const unique = new Map<string, ProfileRow>();
      for (const row of (data ?? []) as ProfileRow[]) unique.set(row.id, row);
      setUsers(Array.from(unique.values()));
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function assign(id: string, role: "teacher" | "student") {
    const target = users.find((user) => user.id === id);
    if (!target || target.role === "super_admin" || id === currentUserId) return;
    const roleLabel = role === "teacher" ? "Guru" : "Siswa";
    if (!window.confirm(`Ubah role ${target.full_name || target.email || "akun ini"} menjadi ${roleLabel}?`)) return;

    setBusyId(id);
    setError("");
    setNotice("");
    const sb = createClient();
    const { error: rpcError } = await sb.rpc("assign_app_role", {
      p_user_id: id,
      p_role: role,
    });
    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice(`Role akun berhasil diubah menjadi ${roleLabel}.`);
    await load();
  }

  return (
    <section className="glass overflow-auto p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-racing text-2xl">MANAJEMEN ROLE</h1>
          <p className="mt-2 text-sm text-blue-100/70">
            Atur akses Guru dan Siswa. Akun Super Admin dilindungi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded-lg border border-cyan-300/30 px-3 py-2 text-sm text-cyan-100 disabled:opacity-50"
        >
          {loading ? "Memuat..." : "Muat ulang"}
        </button>
      </div>

      {error && <p role="alert" className="my-3 rounded-lg bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="my-3 rounded-lg bg-emerald-950/50 p-3 text-sm text-emerald-200">{notice}</p>}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead>
            <tr>
              {["Nama", "Email", "Role", "Aksi"].map((label) => (
                <th key={label} className="p-2 text-blue-200">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="p-5 text-center text-blue-100/70">Memuat daftar akun...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={4} className="p-5 text-center text-blue-100/70">Belum ada akun untuk ditampilkan.</td></tr>
            ) : users.map((user) => {
              const protectedAccount = user.role === "super_admin";
              const isSelf = user.id === currentUserId;
              return (
                <tr key={user.id} className="border-t border-blue-300/15">
                  <td className="p-2">{user.full_name || "—"}</td>
                  <td className="p-2">{user.email || "—"}</td>
                  <td className="p-2">
                    <span className={protectedAccount ? "rounded bg-fuchsia-900/70 px-2 py-1 text-fuchsia-100" : "text-blue-100"}>
                      {user.role}
                    </span>
                    {isSelf && <span className="ml-2 text-[10px] text-cyan-200">(akun Anda)</span>}
                  </td>
                  <td className="p-2">
                    {protectedAccount ? (
                      <span className="text-fuchsia-200/80">Akun dilindungi</span>
                    ) : isSelf ? (
                      <span className="text-blue-100/60">Tidak dapat mengubah role sendiri</span>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          className="rounded bg-blue-800 px-2 py-1 disabled:opacity-40"
                          onClick={() => void assign(user.id, "teacher")}
                        >
                          {busyId === user.id ? "Menyimpan..." : "Guru"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          className="rounded bg-slate-700 px-2 py-1 disabled:opacity-40"
                          onClick={() => void assign(user.id, "student")}
                        >
                          {busyId === user.id ? "Menyimpan..." : "Siswa"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-blue-100/50">
        Total akun: {users.length}. Promosi Super Admin tidak dilakukan melalui tabel ini.
      </p>
    </section>
  );
}
