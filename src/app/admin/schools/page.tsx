"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { NeonButton } from "@/components/ui/NeonButton";

type SchoolRow = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  created_at: string;
  profileCount: number;
  classCount: number;
  questionCount: number;
};

export default function AdminSchools() {
  const [rows, setRows] = useState<SchoolRow[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const sb = createClient();
    const { data, error: listError } = await sb
      .from("schools")
      .select("id,name,code,address,created_at")
      .order("name");
    if (listError) {
      setError(listError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const enriched = await Promise.all((data ?? []).map(async (school) => {
      const [profiles, classes, questions] = await Promise.all([
        sb.from("profiles").select("id", { count: "exact", head: true }).eq("school_id", school.id),
        sb.from("classes").select("id", { count: "exact", head: true }).eq("school_id", school.id),
        sb.from("questions").select("id", { count: "exact", head: true }).eq("school_id", school.id),
      ]);
      return {
        ...school,
        profileCount: profiles.count ?? 0,
        classCount: classes.count ?? 0,
        questionCount: questions.count ?? 0,
      } as SchoolRow;
    }));
    setRows(enriched);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function resetForm() {
    setName("");
    setCode("");
    setAddress("");
    setEditingId(null);
  }

  function startEdit(school: SchoolRow) {
    setEditingId(school.id);
    setName(school.name);
    setCode(school.code ?? "");
    setAddress(school.address ?? "");
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const sb = createClient();
      const payload = {
        name: name.trim(),
        code: code.trim() || null,
        address: address.trim() || null,
      };
      const result = editingId
        ? await sb.from("schools").update(payload).eq("id", editingId)
        : await (async () => {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) throw new Error("Sesi berakhir. Silakan masuk kembali.");
            return sb.from("schools").insert({ ...payload, created_by: user.id });
          })();
      if (result.error) throw result.error;
      setNotice(editingId ? "Data sekolah berhasil diperbarui." : "Sekolah berhasil ditambahkan.");
      resetForm();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan data sekolah.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(school: SchoolRow) {
    const linked = school.profileCount + school.classCount + school.questionCount;
    if (linked > 0) {
      setError(
        `Sekolah tidak dapat dihapus karena masih memiliki ${school.profileCount} profil, ${school.classCount} kelas, dan ${school.questionCount} soal terkait. Pindahkan relasi tersebut terlebih dahulu.`
      );
      setNotice("");
      return;
    }
    if (!window.confirm(`Hapus sekolah "${school.name}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    const sb = createClient();
    const { error: deleteError } = await sb.from("schools").delete().eq("id", school.id);
    setBusy(false);
    if (deleteError) setError(deleteError.message);
    else {
      setNotice("Sekolah berhasil dihapus.");
      if (editingId === school.id) resetForm();
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-racing text-2xl">SEKOLAH & LEMBAGA</h1>

      <form onSubmit={save} className="glass grid gap-3 p-5 md:grid-cols-3">
        <input className="input-neon" required maxLength={160} placeholder="Nama sekolah/lembaga" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input-neon" maxLength={60} placeholder="Kode sekolah (opsional)" value={code} onChange={(e) => setCode(e.target.value)} />
        <input className="input-neon" maxLength={300} placeholder="Alamat (opsional)" value={address} onChange={(e) => setAddress(e.target.value)} />
        <div className="flex flex-wrap gap-2 md:col-span-3">
          <NeonButton type="submit" disabled={busy || !name.trim()}>
            {busy ? "MENYIMPAN…" : editingId ? "SIMPAN PERUBAHAN" : "TAMBAH SEKOLAH"}
          </NeonButton>
          {editingId && (
            <button type="button" onClick={resetForm} disabled={busy} className="rounded-lg border border-blue-300/30 px-4 py-2 text-sm text-blue-100">
              BATAL EDIT
            </button>
          )}
        </div>
      </form>

      {error && <p role="alert" className="rounded-lg bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-950/40 p-3 text-sm text-emerald-200">{notice}</p>}

      <section className="glass overflow-auto p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="panel-title">DAFTAR SEKOLAH ({rows.length})</h2>
          <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs text-cyan-100 disabled:opacity-50">
            {loading ? "Memuat…" : "MUAT ULANG"}
          </button>
        </div>
        <table className="mt-3 w-full min-w-[850px] text-left text-sm">
          <thead>
            <tr>
              {["Nama", "Kode", "Alamat", "Penggunaan", "Aksi"].map((label) => (
                <th className="p-2 text-blue-200" key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="p-4 text-center text-blue-100/60">Memuat data sekolah…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="p-4 text-center text-blue-100/60">Belum ada sekolah terdaftar.</td></tr>
            ) : rows.map((school) => {
              const linked = school.profileCount + school.classCount + school.questionCount;
              return (
                <tr className="border-t border-blue-300/15" key={school.id}>
                  <td className="p-2">{school.name}</td>
                  <td className="p-2">{school.code || "—"}</td>
                  <td className="p-2">{school.address || "—"}</td>
                  <td className="p-2 text-xs text-blue-100/75">
                    {school.profileCount} profil · {school.classCount} kelas · {school.questionCount} soal
                  </td>
                  <td className="p-2">
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => startEdit(school)} className="text-xs text-cyan-200">Edit</button>
                      <button
                        type="button"
                        disabled={busy || linked > 0}
                        title={linked > 0 ? "Tidak dapat dihapus selama masih digunakan" : "Hapus sekolah"}
                        onClick={() => void remove(school)}
                        className="text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        {linked > 0 ? "Digunakan" : "Hapus"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-blue-100/50">
          Sekolah yang masih terhubung dengan profil, kelas, atau soal tidak dapat dihapus.
        </p>
      </section>
    </div>
  );
}
