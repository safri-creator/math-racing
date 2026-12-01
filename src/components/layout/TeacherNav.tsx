"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Radio, Trophy, BookOpen, Users, Medal, FileSpreadsheet, Settings } from "lucide-react";

const links = [
  ["/teacher", Home, "Dashboard"],
  ["/teacher/live", Radio, "Live Race"],
  ["/teacher/events", Trophy, "Buat Event"],
  ["/teacher/classes", Users, "Kelas & Sekolah"],
  ["/teacher/questions", BookOpen, "Bank Soal"],
  ["/teacher/students", Users, "Peserta"],
  ["/teacher/results", Medal, "Hasil & Peringkat"],
  ["/teacher/certificates", Medal, "Sertifikat"],
  ["/teacher/reports", FileSpreadsheet, "Laporan"],
  ["/teacher/settings", Settings, "Pengaturan"],
] as const;

export default function TeacherNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi guru" className="mr-teacher-nav mt-8 grid gap-2">
      {links.map(([href, Icon, label]) => {
        const active = href === "/teacher" ? pathname === href : pathname.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={"sidebar-link" + (active ? " active" : "")}>
            <Icon className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
