"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";

export default function LogoutButton() {
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  async function logout() {
    if(busy)return;
    setBusy(true);
    const sb=createClient();
    const {error}=await sb.auth.signOut();
    setBusy(false);
    if(error){window.alert("Gagal keluar: "+error.message);return;}
    router.replace("/login");
    router.refresh();
  }
  return <button type="button" disabled={busy} onClick={logout} className="sidebar-link mt-8 w-full text-red-200 disabled:opacity-50"><LogOut className="h-4 w-4"/>{busy?"Keluar…":"Keluar"}</button>;
}
