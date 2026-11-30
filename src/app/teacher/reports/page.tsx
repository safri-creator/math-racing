"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase/client";
import * as XLSX from "xlsx";
import {jsPDF} from "jspdf";
import {NeonButton} from "@/components/ui/NeonButton";

type Format="xlsx"|"csv"|"pdf";
export default function Reports(){
 const[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function exportData(format:Format){
  setBusy(true);setError("");setNotice("");
  try{
   const sb=createClient();const{data:{user}}=await sb.auth.getUser();if(!user)throw new Error("Login ulang.");
   const{data:events,error:ee}=await sb.from("events").select("id,title,code,status,created_at").eq("teacher_id",user.id);if(ee)throw ee;
   const ids=(events||[]).map(e=>e.id);
   const{data:competitions,error:ce}=ids.length?await sb.from("competitions").select("id,event_id,title,status,started_at,finished_at,result_locked_at").in("event_id",ids):{data:[],error:null};if(ce)throw ce;
   const cids=(competitions||[]).map(c=>c.id);
   const{data:participants,error:pe}=cids.length?await sb.from("competition_participants").select("id,competition_id,student_id,display_name,score,correct_count,wrong_count,progress,status,joined_at,finished_at").in("competition_id",cids):{data:[],error:null};if(pe)throw pe;
   const rows=(participants||[]).map(p=>({Event:events?.find(e=>e.id===competitions?.find(c=>c.id===p.competition_id)?.event_id)?.title||"",Kompetisi:competitions?.find(c=>c.id===p.competition_id)?.title||"",Nama:p.display_name,Skor:p.score,Benar:p.correct_count,Salah:p.wrong_count,Progres:p.progress,Status:p.status,Bergabung:p.joined_at,Selesai:p.finished_at}));
   const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(events||[]),"Event");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(competitions||[]),"Kompetisi");XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),"Hasil Peserta");
   if(format==="xlsx"){XLSX.writeFile(wb,"MATH-RACING-Laporan.xlsx");}
   if(format==="csv"){const csv=XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows));const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="MATH-RACING-Hasil.csv";a.click();URL.revokeObjectURL(url);}
   if(format==="pdf"){const pdf=new jsPDF({orientation:"landscape"});pdf.setFont("helvetica","bold");pdf.setFontSize(17);pdf.text("MATH RACING — LAPORAN KOMPETISI",14,16);pdf.setFont("helvetica","normal");pdf.setFontSize(8);pdf.text("Penyelenggara: "+user.email,14,22);let y=31;const headers=["No","Event","Nama Peserta","Skor","Benar","Salah","Progres","Status"];const widths=[10,65,55,18,18,18,22,30];let x=14;pdf.setFont("helvetica","bold");headers.forEach((h,i)=>{pdf.text(h,x,y);x+=widths[i];});y+=5;pdf.setFont("helvetica","normal");rows.forEach((r,i)=>{if(y>190){pdf.addPage();y=18;}const vals=[String(i+1),String(r.Event).slice(0,38),String(r.Nama).slice(0,30),String(r.Skor),String(r.Benar),String(r.Salah),String(r.Progres)+"%",String(r.Status)];let xx=14;vals.forEach((v,j)=>{pdf.text(v,xx,y);xx+=widths[j];});y+=6;});pdf.save("MATH-RACING-Laporan.pdf");}
   setNotice("Laporan berhasil disiapkan.");
  }catch(e){setError(e instanceof Error?e.message:"Export gagal.");}finally{setBusy(false);}
 }
 return <section className="glass space-y-5 p-6"><p className="stat-label">RACE ANALYTICS</p><h1 className="font-racing text-2xl">LAPORAN KOMPETISI</h1><p className="text-sm text-blue-100/60">Unduh data event, kompetisi, dan hasil peserta dari event yang Anda kelola.</p><div className="flex flex-wrap gap-3"><NeonButton disabled={busy} onClick={()=>exportData("xlsx")}>⬇ EXCEL XLSX</NeonButton><NeonButton tone="blue" disabled={busy} onClick={()=>exportData("csv")}>⬇ CSV</NeonButton><NeonButton tone="gold" disabled={busy} onClick={()=>exportData("pdf")}>⬇ PDF</NeonButton></div>{busy&&<p className="text-cyan-200">Mengumpulkan hasil dari database…</p>}{notice&&<p className="text-green-300">{notice}</p>}{error&&<p role="alert" className="text-red-300">{error}</p>}</section>;
}
