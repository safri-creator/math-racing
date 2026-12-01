"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, School, ShieldCheck, Trophy, Users } from "lucide-react";

const links = [
  ["/admin", Activity, "Dashboard"],
  ["/admin/users", Users, "Akun Guru & Siswa"],
  ["/admin/schools", School, "Sekolah"],
  ["/admin/events", Trophy, "Semua Event"],
  ["/admin/audit", ShieldCheck, "Audit Sistem"],
] as const;

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi administrator" className="mr-admin-nav mt-8 grid gap-3 text-sm">
      {links.map(([href, Icon, label]) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={active ? "active" : ""}>
          <Icon size={16} aria-hidden="true"/><span>{label}</span>
        </Link>;
      })}
    </nav>
  );
}
