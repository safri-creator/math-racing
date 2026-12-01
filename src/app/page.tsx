import Link from "next/link";
import { ArrowRight, BookOpen, CircleHelp, Flag, Gamepad2, Layers3, Lightbulb, LogIn, Radio, Trophy, Users, ShieldCheck } from "lucide-react";
import { NeonButton } from "@/components/ui/NeonButton";
import RacingScene from "@/components/racing/RacingScene";

const features = [
  { icon: Layers3, value: "3", title: "LEVEL SOAL", detail: "Turbo · Atraksi · Kecepatan" },
  { icon: Gamepad2, value: "3D", title: "ARENA 3D", detail: "Lintasan balap realistis" },
  { icon: Radio, value: "LIVE", title: "LIVE RACE", detail: "Pantauan waktu nyata" },
  { icon: ShieldCheck, value: "ANTI-CHEAT", title: "MODE KETAT", detail: "Kompetisi lebih adil" },
];

export default function LandingPage() {
  return (
    <main className="mr-landing">
      <div className="mr-landing-frame">
        <header className="mr-landing-nav">
          <Link href="/" className="mr-landing-brand" aria-label="MATH RACING Beranda">
            <span className="mr-landing-brandline"><i>▦</i> MATH <b>RACING</b></span>
            <small>Race Your Brain. Be The Champion</small>
          </Link>
          <nav aria-label="Navigasi utama">
            <a className="active" href="#beranda"><Flag size={13}/> Beranda</a>
            <a href="#fitur"><Layers3 size={13}/> Fitur</a>
            <a href="#panduan"><BookOpen size={13}/> Panduan</a>
            <a href="#tentang"><CircleHelp size={13}/> Tentang</a>
            <Link className="mr-landing-register-nav" href="/register"><Users size={13}/> Daftar</Link>
            <Link className="mr-landing-login" href="/login"><LogIn size={13}/> Login</Link>
          </nav>
        </header>

        <section id="beranda" className="mr-landing-hero">
          <div className="mr-landing-copy">
            <p className="mr-landing-eyebrow"><i/> MATHEMATICS RACING COMPETITION</p>
            <h1 className="mr-brand-hero">MATH <em>RACING</em></h1>
            <p className="mr-landing-tagline">Race Your Brain. Be The Champion</p>
            <p className="mr-landing-description">Platform Kompetisi Matematika Interaktif Berbasis Game Balap Motor 3D. Jawab tantangan, pacu motor, aktifkan turbo, dan rebut podium juara!</p>
            <div className="mr-landing-ctas">
              <Link href="/register" className="mr-landing-register"><Users size={15}/> DAFTAR SEKARANG <ArrowRight size={16}/></Link>
              <Link href="/login" className="mr-landing-enter"><Gamepad2 size={16}/> MASUK KE ARENA</Link>
            </div>
            <div id="fitur" className="mr-landing-features">
              {features.map(({icon:Icon,value,title,detail})=><article key={title}>
                <Icon size={19}/><strong>{value}</strong><b>{title}</b><small>{detail}</small>
              </article>)}
            </div>
          </div>

          <div className="mr-landing-race">
            <div className="mr-landing-race-sky"/>
            <div className="mr-landing-race-glow"/>
            <div className="mr-landing-race-top"><span><i/> GRAND PRIX · LIVE EXPERIENCE</span><b>🏁 MATH RACING</b></div>
            
            <div className="mr-landing-scene"><RacingScene className="h-full min-h-0" showcase/></div>
            <div className="mr-landing-race-label red"><b>#1</b><span>Pembalap 01<small>87% PROGRESS</small></span></div>
            <div className="mr-landing-race-label blue"><b>#2</b><span>Pembalap 02<small>72% PROGRESS</small></span></div>
            <div className="mr-landing-race-bottom"><span>🏟 CIRCUIT GRAND PRIX</span><span>3D RACE · REAL-TIME</span></div>
          </div>
        </section>

        <section id="panduan" className="mr-landing-lower">
          <div><Lightbulb size={16}/><span><b>Belajar sambil berkompetisi</b><small>Jawab benar, tingkatkan kecepatan, dan kejar garis finis.</small></span></div>
          <div id="tentang"><Radio size={16}/><span><b>Kompetisi real-time</b><small>Guru memantau balapan dan peringkat peserta secara langsung.</small></span></div>
        </section>
        <footer>© {new Date().getFullYear()} MATH RACING · RACE YOUR BRAIN. BE THE CHAMPION.</footer>
      </div>
    </main>
  );
}
