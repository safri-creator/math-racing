import Link from "next/link";
import { ArrowLeft, CalendarDays, Flag, LockKeyhole, Trophy } from "lucide-react";
import { NeonButton } from "@/components/ui/NeonButton";

export default function PublicEvents(){
 return <main className="mr-events-page min-h-screen px-5 py-8">
  <header className="mx-auto flex max-w-6xl items-center justify-between">
   <Link href="/" className="mr-home-brand"><span className="mr-home-brand-main">🏁 MATH <b>RACING</b></span><small>RACE YOUR BRAIN</small></Link>
   <Link href="/login" className="mr-home-events">LOGIN →</Link>
  </header>
  <section className="mx-auto mt-16 max-w-4xl">
   <Link href="/" className="mr-events-back"><ArrowLeft size={15}/> KEMBALI KE BERANDA</Link>
   <div className="mr-events-panel mt-7">
    <div className="mr-events-icon"><Trophy size={30}/></div>
    <p className="mr-events-kicker">MATH RACING · COMPETITION HUB</p>
    <h1>EVENT <span>KOMPETISI</span></h1>
    <p className="mr-events-description">Arena kompetisi matematika untuk pembalap dari berbagai kelas dan sekolah. Masuk ke akun untuk melihat event yang tersedia dan bergabung menggunakan kode balapan dari guru.</p>
    <div className="mr-events-info"><div><CalendarDays size={19}/><span><b>JADWAL KOMPETISI</b><small>Daftar event sesuai kelas dan akses akun</small></span></div><div><LockKeyhole size={19}/><span><b>AKSES PESERTA</b><small>Login diperlukan untuk melihat event</small></span></div></div>
    <div className="mr-events-actions"><Link href="/login"><NeonButton tone="blue">LOGIN PEMBALAP</NeonButton></Link><Link href="/register"><NeonButton tone="gold">DAFTAR AKUN</NeonButton></Link></div>
   </div>
  </section>
 </main>
}
