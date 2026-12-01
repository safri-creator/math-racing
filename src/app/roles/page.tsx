import Link from "next/link";
import { ArrowLeft, GraduationCap, Presentation, Settings, ShieldCheck } from "lucide-react";

const roles = [
  { href: "/login/student", title: "SISWA", description: "Ikut kompetisi, jawab soal, pacu motor, dan raih podium.", action: "MASUK SEBAGAI SISWA", icon: GraduationCap, tone: "student" },
  { href: "/login/teacher", title: "GURU", description: "Buat event, susun bank soal, pantau balapan, dan unduh laporan.", action: "MASUK SEBAGAI GURU", icon: Presentation, tone: "teacher" },
  { href: "/login/admin", title: "ADMIN", description: "Kelola akun, sekolah, event global, dan audit sistem.", action: "MASUK SEBAGAI ADMIN", icon: Settings, tone: "admin" },
];

export default function RoleSelectionPage() {
  return (
    <main className="mr-roles-page min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="mr-landing-brand">
            <span className="mr-landing-brandline">🏁 MATH <b>RACING</b></span>
            <small>RACE YOUR BRAIN. BE THE CHAMPION.</small>
          </Link>
          <Link href="/" className="mr-roles-back"><ArrowLeft size={15}/> BERANDA</Link>
        </header>

        <section className="mr-roles-panel mt-10 sm:mt-16">
          <div className="text-center">
            <p className="stat-label">WELCOME TO THE GRAND PRIX</p>
            <h1 className="mt-3 font-racing text-2xl font-black sm:text-3xl">PILIH PERAN ANDA</h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-blue-100/70">Pilih area masuk sesuai akun MATH RACING Anda. Hak akses akan diverifikasi saat login.</p>
          </div>
          <div className="mr-role-grid mt-8">
            {roles.map(({ href, title, description, action, icon: Icon, tone }) => (
              <Link href={href} key={tone} className={"mr-role-card " + tone}>
                <div className="mr-role-icon"><Icon size={38}/></div>
                <h2>{title}</h2>
                <p>{description}</p>
                <span>{action} <span aria-hidden="true">→</span></span>
              </Link>
            ))}
          </div>
          <p className="mr-roles-security"><ShieldCheck size={15}/> Setiap peran hanya dapat masuk menggunakan akun dengan hak akses yang sesuai.</p>
          <p className="mt-4 text-center text-sm text-blue-100/60">Belum memiliki akun siswa? <Link href="/register" className="font-bold text-cyan-300">Daftar di sini</Link></p>
        </section>
      </div>
    </main>
  );
}
