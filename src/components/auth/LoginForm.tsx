"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { roleHome, isUserRole } from "@/lib/auth/roles";
import { NeonButton } from "@/components/ui/NeonButton";

type LoginRole = "student" | "teacher" | "super_admin" | null;

const roleNames: Record<Exclude<LoginRole, null>, string> = {
  student: "SISWA",
  teacher: "GURU",
  super_admin: "ADMINISTRATOR",
};

export default function LoginForm({ expectedRole = null }: { expectedRole?: LoginRole }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const sb = createClient();
      const { data, error } = await sb.functions.invoke("login-with-identifier", {
        body: { identifier: identifier.trim(), password },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.access_token || !data?.refresh_token) {
        throw new Error("Login server tidak mengembalikan sesi.");
      }

      const { data: sessionData, error: sessionError } = await sb.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessionError) throw sessionError;
      if (!sessionData.user) throw new Error("Sesi login tidak ditemukan.");

      const { data: profile, error: profileError } = await sb.from("profiles")
        .select("role")
        .eq("id", sessionData.user.id)
        .single();

      if (profileError || !isUserRole(profile?.role)) {
        await sb.auth.signOut();
        throw new Error("Role akun belum diatur oleh administrator.");
      }
      if (expectedRole && profile.role !== expectedRole) {
        await sb.auth.signOut();
        const actual = roleNames[profile.role as Exclude<LoginRole, null>] || profile.role;
        throw new Error("Akun ini terdaftar sebagai " + actual + ". Pilih peran yang sesuai untuk masuk.");
      }

      router.replace(roleHome(profile.role));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal.");
    } finally {
      setLoading(false);
    }
  }

  const heading = expectedRole ? "LOGIN " + roleNames[expectedRole] : "LOGIN MATH RACING";

  return (
    <main className="mr-auth-page grid min-h-screen place-items-center px-5 py-12">
      <section className="mr-auth-card glass w-full max-w-md p-7">
        <Link href="/" className="font-racing text-lg font-black">🏁 MATH <span className="text-amber-400">RACING</span></Link>
        <p className="mt-2 text-xs font-bold tracking-[.2em] text-cyan-300">RACE YOUR BRAIN. BE THE CHAMPION.</p>
        <h1 className="mt-7 font-racing text-2xl">{heading}</h1>
        <p className="mb-6 mt-2 text-blue-100/65">Masuk menggunakan username atau email dan password. Sistem akan memeriksa hak akses akun Anda.</p>
        <form onSubmit={submit} className="grid gap-4">
          <label className="text-sm font-bold text-blue-100">Username atau email
            <input className="input-neon mt-1" type="text" autoComplete="username" required value={identifier} onChange={e => setIdentifier(e.target.value)}/>
          </label>
          <label className="text-sm font-bold text-blue-100">Password
            <input className="input-neon mt-1" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/>
          </label>
          {error && <p role="alert" className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-sm text-red-200">{error}</p>}
          <NeonButton type="submit" disabled={loading}>{loading ? "MEMERIKSA AKUN…" : "MASUK KE DASHBOARD"}</NeonButton>
        </form>
        <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-cyan-200">
          <Link href="/forgot-password">Lupa password?</Link>
          <Link href="/register">Daftar akun</Link>
          <Link href="/roles">Ganti peran</Link>
        </div>
      </section>
    </main>
  );
}
