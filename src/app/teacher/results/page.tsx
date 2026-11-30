import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function Results() {
  const sb = createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: events, error } = await sb.from("events")
    .select("id,title,status,created_at")
    .eq("teacher_id",user.id)
    .order("created_at",{ascending:false});
  return <div className="space-y-5"><h1 className="font-racing text-2xl">HASIL & PERINGKAT</h1>
    {error && <p className="text-red-300">{error.message}</p>}
    <div className="grid gap-3">{(events||[]).map(e=><Link href={`/teacher/live?event=${e.id}`} className="glass flex items-center justify-between p-4" key={e.id}><b>{e.title}</b><span className="text-xs text-cyan-300">{e.status}</span></Link>)}</div>
    {!events?.length && <p className="text-blue-200/60">Belum ada event.</p>}
  </div>;
}