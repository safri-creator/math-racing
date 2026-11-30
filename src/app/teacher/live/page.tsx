import { Suspense } from "react";
import LivePageClient from "./LivePageClient";
export default function LivePage() {
  return <Suspense fallback={<div className="grid min-h-[60vh] place-items-center font-racing text-cyan-300">MEMUAT LIVE CONTROL ROOM…</div>}><LivePageClient /></Suspense>;
}
