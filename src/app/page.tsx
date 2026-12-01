import Link from "next/link";
import { Flag, Layers3, Trophy, UserRoundPlus, LogIn, ArrowRight } from "lucide-react";
import RacingScene from "@/components/racing/RacingScene";

const showcaseRiders = [
  { id: "showcase-1", name: "Zaenal04", progress: 82, color: "#ff263f", lane: 4, rank: 1 },
  { id: "showcase-2", name: "Syafiq", progress: 67, color: "#126dff", lane: 3, rank: 2 },
  { id: "showcase-3", name: "Riafky", progress: 52, color: "#18d45c", lane: 2, rank: 3 },
  { id: "showcase-4", name: "Rizky", progress: 37, color: "#ffc21d", lane: 1, rank: 4 },
  { id: "showcase-5", name: "Fajar", progress: 22, color: "#bd35ff", lane: 0, rank: 5 },
];

const racerLabels = [
  { rank: 1, name: "Zaenal04", progress: 82, className: "r1" },
  { rank: 2, name: "Syafiq", progress: 67, className: "r2" },
  { rank: 3, name: "Riafky", progress: 52, className: "r3" },
  { rank: 4, name: "Rizky", progress: 37, className: "r4" },
  { rank: 5, name: "Fajar", progress: 22, className: "r5" },
];

export default function LandingPage() {
  return (
    <main className="mr-ref-home">
      <div className="mr-ref-frame">
        <header className="mr-ref-header">
          <Link href="/" className="mr-ref-brand" aria-label="MATH RACING — Beranda">
            <span className="mr-ref-brandline"><i aria-hidden="true">▦</i><b>MATH</b><strong>RACING</strong></span>
            <small>Race Your Brain, Be The Champion</small>
          </Link>
          <nav className="mr-ref-header-actions" aria-label="Akun">
            <Link href="/register" className="mr-ref-register"><UserRoundPlus size={21} strokeWidth={3}/> DAFTAR</Link>
            <Link href="/roles" className="mr-ref-login"><LogIn size={21} strokeWidth={3}/> LOGIN</Link>
          </nav>
        </header>

        <section className="mr-ref-hero" aria-labelledby="mr-ref-title">
          <div className="mr-ref-copy">
            <h1 id="mr-ref-title">
              <span>SAATNYA</span>
              <span>TAKLUKKAN</span>
              <span className="cyan">TANTANGAN</span>
              <span className="gold">MATEMATIKA!</span>
            </h1>
            <p className="mr-ref-description">Jawab soal, pacu motor, aktifkan turbo, dan rebut posisi juara. Kompetisi matematika terasa seperti kejuaraan balap sungguhan.</p>

            <div className="mr-ref-ctas">
              <Link href="/register" className="mr-ref-cta-register"><UserRoundPlus size={23} fill="currentColor"/> DAFTAR SEKARANG <ArrowRight size={22}/></Link>
              <Link href="/roles" className="mr-ref-cta-arena"><Flag size={23} fill="currentColor"/> MASUK KE ARENA</Link>
            </div>

            <div className="mr-ref-features" aria-label="Fitur utama MATH RACING">
              <article><Layers3 size={34} strokeWidth={3}/><strong>3</strong><b>LEVEL SOAL</b></article>
              <article><Flag size={34} strokeWidth={3}/><strong>3D</strong><b>RACING ARENA</b></article>
              <article><Trophy size={34} strokeWidth={3}/><strong>LIVE</strong><b>LEADERBOARD</b></article>
            </div>
          </div>

          <div className="mr-ref-arena" aria-label="Pratinjau arena balap MATH RACING">
            <div className="mr-ref-finish-sign"><span>▦</span><b>FINISH</b><span>▦</span></div>
            <div className="mr-ref-scene">
              <RacingScene riders={showcaseRiders} className="mr-ref-canvas" showcase/>
            </div>
            <div className="mr-ref-racer-labels" aria-label="Contoh urutan pembalap">
              {racerLabels.map((rider) => (
                <div key={rider.rank} className={"mr-ref-racer-label " + rider.className}>
                  <b>{rider.rank}</b><span>{rider.name}</span><i><span style={{ width: rider.progress + "%" }}/></i>
                </div>
              ))}
            </div>
            <div className="mr-ref-arena-glow" aria-hidden="true"/>
          </div>
        </section>
      </div>
    </main>
  );
}
