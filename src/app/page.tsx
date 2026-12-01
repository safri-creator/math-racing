import Link from "next/link";
import { ArrowRight, Flag, Gauge, Radio, ShieldCheck, Trophy, Users, Zap } from "lucide-react";
import { NeonButton } from "@/components/ui/NeonButton";
import RacingScene from "@/components/racing/RacingScene";

const highlights = [
  { icon: Trophy, title: "KOMPETISI LIVE", detail: "Bersaing dan pantau posisi secara langsung." },
  { icon: Zap, title: "TURBO & ATRAKSI", detail: "Jawaban tepat membuat motormu melaju." },
  { icon: ShieldCheck, title: "FAIR PLAY", detail: "Sistem perlombaan dengan validasi server." },
  { icon: Users, title: "UNTUK SEKOLAH", detail: "Guru mengelola event, kelas, dan hasil." },
];

export default function LandingPage() {
  return (
    <main className="mr-home min-h-screen overflow-hidden">
      <header className="mr-home-header relative z-20 mx-auto flex max-w-[1600px] items-center justify-between px-5 py-5">
        <Link href="/" className="mr-home-brand" aria-label="MATH RACING beranda">
          <span className="mr-home-brand-main"><span aria-hidden="true">🏁</span> MATH <b>RACING</b></span>
          <small>RACE YOUR BRAIN</small>
        </Link>
        <nav className="flex items-center gap-3">
          <Link href="/events" className="mr-home-events hidden sm:block">Event Kompetisi</Link>
          <Link href="/login"><NeonButton tone="blue">LOGIN</NeonButton></Link>
          <Link href="/register"><NeonButton tone="gold">DAFTAR</NeonButton></Link>
        </nav>
      </header>

      <section className="mr-home-hero relative mx-auto grid max-w-[1600px] items-center gap-5 px-5 pb-12 pt-5 lg:grid-cols-[.88fr_1.12fr]">
        <div className="mr-home-copy relative z-10 py-8 lg:py-14">
          <div className="mr-home-kicker"><span /> MATHEMATICS ESPORTS PLATFORM</div>
          <div className="mr-home-season"><Flag size={14}/> THE NEXT GENERATION OF MATH COMPETITION</div>
          <h1>SAATNYA TAKLUKKAN <span>TANTANGAN MATEMATIKA!</span></h1>
          <p className="mr-home-description">Bukan sekadar menjawab soal. Nyalakan mesin, pacu motor balapmu, aktifkan turbo, dan rebut podium juara dalam arena matematika 3D.</p>
          <div className="mr-home-actions">
            <Link href="/register"><NeonButton tone="gold">MULAI BALAPAN <ArrowRight className="ml-2 inline h-4 w-4"/></NeonButton></Link>
            <Link href="/login"><NeonButton tone="blue">MASUK KE ARENA</NeonButton></Link>
          </div>
          <div className="mr-home-stats">
            <div><strong>3D</strong><span>RACING ARENA</span></div>
            <div><strong><Radio size={22}/></strong><span>LIVE RACE</span></div>
            <div><strong><Gauge size={24}/></strong><span>REAL-TIME SPEED</span></div>
          </div>
        </div>

        <div className="mr-home-visual">
          <div className="mr-home-visual-glow"/>
          <div className="mr-home-visual-top"><span><i/> LIVE RACE EXPERIENCE</span><b>MR · 01</b></div>
          <div className="mr-home-scene">
            <RacingScene className="h-full min-h-0"/>
          </div>
          <div className="mr-home-rider-card mr-home-rider-one"><span className="mr-home-rider-dot red"/> <div><b>RIDER 01</b><small>FULL THROTTLE</small></div><strong>01</strong></div>
          <div className="mr-home-rider-card mr-home-rider-two"><span className="mr-home-rider-dot cyan"/> <div><b>RIDER 02</b><small>CHASE MODE</small></div><strong>02</strong></div>
          <div className="mr-home-speed"><Gauge size={17}/><span><b>RACE</b><small>YOUR BRAIN</small></span></div>
          <div className="mr-home-visual-bottom"><span>🏁 CIRCUIT MODE</span><span>3D · LIVE · COMPETITIVE</span></div>
        </div>
      </section>

      <section className="mr-home-highlights mx-auto grid max-w-[1600px] gap-4 px-5 pb-16 sm:grid-cols-2 xl:grid-cols-4">
        {highlights.map(({icon: Icon,title,detail}) => (
          <article key={title} className="mr-home-feature">
            <span className="mr-home-feature-icon"><Icon size={22}/></span>
            <div><h2>{title}</h2><p>{detail}</p></div>
          </article>
        ))}
      </section>
      <footer className="mr-home-footer border-t border-blue-400/20 px-5 py-7 text-center text-sm">© {new Date().getFullYear()} MATH RACING · RACE YOUR BRAIN. BE THE CHAMPION.</footer>
    </main>
  );
}
