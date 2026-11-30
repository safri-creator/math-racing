import Link from "next/link";
import { Flag, Trophy, Zap, ShieldCheck, Users, Timer, ArrowRight } from "lucide-react";
import { NeonButton } from "@/components/ui/NeonButton";
import RacingScene from "@/components/racing/RacingScene";

export default function LandingPage() {
  return <main className="min-h-screen overflow-hidden">
    <header className="relative z-10 mx-auto flex max-w-[1500px] items-center justify-between px-5 py-5">
      <Link href="/" className="font-racing text-xl font-black italic tracking-tight">🏁 MATH <span className="text-amber-400">RACING</span><small className="block font-body text-xs tracking-[.22em] text-blue-200">RACE YOUR BRAIN</small></Link>
      <nav className="flex items-center gap-3"><Link href="/events" className="hidden text-sm font-bold text-blue-100 sm:block">Event Kompetisi</Link><Link href="/login"><NeonButton tone="blue">LOGIN</NeonButton></Link><Link href="/register"><NeonButton tone="gold">DAFTAR</NeonButton></Link></nav>
    </header>
    <section className="relative mx-auto grid min-h-[620px] max-w-[1500px] items-center gap-6 px-5 pb-12 pt-4 lg:grid-cols-[.9fr_1.1fr]">
      <div className="relative z-10 py-12"><div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-blue-950/70 px-4 py-2 text-xs font-extrabold tracking-[.18em] text-cyan-200"><span className="h-2 w-2 animate-pulse rounded-full bg-green-400"/> MATHEMATICS ESPORTS PLATFORM</div>
      <h1 className="font-racing text-4xl font-black leading-[1.12] md:text-6xl">SAATNYA TAKLUKKAN <span className="block bg-gradient-to-r from-cyan-300 via-blue-400 to-fuchsia-400 bg-clip-text text-transparent">TANTANGAN MATEMATIKA!</span></h1>
      <p className="mt-6 max-w-xl text-xl text-blue-100/80">Jawab soal, pacu motor, aktifkan turbo, dan rebut posisi juara. Kompetisi matematika terasa seperti kejuaraan balap sungguhan.</p>
      <div className="mt-8 flex flex-wrap gap-3"><Link href="/register"><NeonButton tone="gold">DAFTAR SEKARANG <ArrowRight className="ml-2 inline h-4 w-4"/></NeonButton></Link><Link href="/login"><NeonButton tone="blue">MASUK KE ARENA</NeonButton></Link></div>
      <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">{[["3","LEVEL SOAL"],["3D","RACING ARENA"],["LIVE","LEADERBOARD"]].map(([v,l])=><div className="stat-card" key={l}><div className="stat-value text-cyan-300">{v}</div><div className="stat-label">{l}</div></div>)}</div></div>
      <div className="relative h-[420px] lg:h-[590px]"><div className="absolute inset-4 rounded-[40%] bg-blue-500/10 blur-3xl"/><RacingScene className="h-full min-h-0 rounded-3xl border border-blue-400/30 shadow-[0_0_65px_#176dff44]"/></div>
    </section>
    <section className="mx-auto grid max-w-[1500px] gap-4 px-5 pb-16 md:grid-cols-4">{[[Trophy,"Kompetisi Live","Bersaing dan lihat posisi secara langsung."],[Zap,"Turbo · Atraksi · HOTS","Tantangan bertingkat dari mudah sampai penalaran."],[ShieldCheck,"Fair Play","Validasi skor di server dan catatan aktivitas."],[Users,"Untuk Sekolah","Guru mengelola kelas, event, dan hasil belajar."]].map(([Icon,title,desc]:any)=><article key={title} className="glass p-5"><Icon className="mb-4 h-7 w-7 text-cyan-300"/><h2 className="font-racing text-sm">{title}</h2><p className="mt-2 text-blue-100/65">{desc}</p></article>)}</section>
    <footer className="border-t border-blue-400/20 px-5 py-7 text-center text-sm text-blue-200/60">© {new Date().getFullYear()} MATH RACING · RACE YOUR BRAIN. BE THE CHAMPION.</footer>
  </main>;
}
