"use client";

import { useState } from "react";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { Download } from "lucide-react";

type Props={certificate:{certificate_no:string;kind:string;qr_payload:string;issued_at:string;student_name?:string;school_name?:string;event_title?:string;rank?:number|null}};
const labels:Record<string,string>={champion_1:"JUARA 1",champion_2:"JUARA 2",champion_3:"JUARA 3",participant:"PESERTA",special:"PENGHARGAAN KHUSUS"};

export default function DownloadCertificate({certificate:c}:Props){
 const[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function download(){
  setBusy(true);setError("");
  try{
   const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
   const w=297,h=210;
   pdf.setFillColor(5,15,42);pdf.rect(0,0,w,h,"F");
   pdf.setDrawColor(28,174,255);pdf.setLineWidth(1.4);pdf.roundedRect(8,8,w-16,h-16,5,5,"S");
   pdf.setDrawColor(167,72,255);pdf.setLineWidth(.5);pdf.roundedRect(13,13,w-26,h-26,4,4,"S");
   pdf.setTextColor(255,199,55);pdf.setFont("helvetica","bold");pdf.setFontSize(17);pdf.text("MATH RACING",w/2,34,{align:"center"});
   pdf.setTextColor(255,255,255);pdf.setFontSize(25);pdf.text("SERTIFIKAT PENGHARGAAN",w/2,55,{align:"center"});
   pdf.setTextColor(150,220,255);pdf.setFontSize(11);pdf.text("RACE YOUR BRAIN. BE THE CHAMPION.",w/2,65,{align:"center"});
   pdf.setTextColor(220,230,255);pdf.setFontSize(12);pdf.text("Diberikan kepada",w/2,84,{align:"center"});
   pdf.setTextColor(255,205,60);pdf.setFontSize(27);pdf.text(c.student_name||"Peserta MATH RACING",w/2,101,{align:"center"});
   pdf.setTextColor(220,230,255);pdf.setFontSize(12);pdf.text("Atas pencapaian dalam kompetisi",w/2,114,{align:"center"});
   pdf.setTextColor(255,255,255);pdf.setFontSize(17);pdf.text(c.event_title||"Kompetisi Matematika",w/2,127,{align:"center"});
   pdf.setTextColor(90,245,160);pdf.setFontSize(18);pdf.text(labels[c.kind]||"PENGHARGAAN",w/2,143,{align:"center"});
   if(c.rank) {pdf.setTextColor(220,230,255);pdf.setFontSize(11);pdf.text("Peringkat "+c.rank,w/2,152,{align:"center"});}
   const date=new Date(c.issued_at).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});
   pdf.setTextColor(190,205,235);pdf.setFontSize(10);pdf.text("Diterbitkan: "+date,w/2,166,{align:"center"});
   pdf.text("Nomor: "+c.certificate_no,w/2,174,{align:"center"});
   const verifyUrl=window.location.origin+"/verify/"+encodeURIComponent(c.qr_payload);
   const qr=await QRCode.toDataURL(verifyUrl,{width:256,margin:1});
   pdf.addImage(qr,"PNG",w-48,h-49,30,30);
   pdf.setFontSize(7);pdf.text("SCAN UNTUK VERIFIKASI",w-33,h-15,{align:"center"});
   pdf.setFontSize(9);pdf.text("Penyelenggara MATH RACING",30,h-31);
   pdf.text("Sertifikat digital terverifikasi melalui QR Code",30,h-24);
   pdf.save(c.certificate_no+".pdf");
  }catch(e){setError(e instanceof Error?e.message:"Gagal membuat sertifikat PDF.");}
  finally{setBusy(false);}
 }
 return <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={download} className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/40 bg-blue-900/60 px-3 py-2 text-xs font-bold text-cyan-100 disabled:opacity-50"><Download size={14}/>{busy?"MENYIAPKAN PDF…":"UNDUH SERTIFIKAT"}</button>{error&&<span className="text-xs text-red-300">{error}</span>}</div>;
}
