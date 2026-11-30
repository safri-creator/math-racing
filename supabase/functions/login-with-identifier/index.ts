import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
async function hash(value:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"Method not allowed"},405);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply({error:"Konfigurasi autentikasi server belum lengkap."},500);
  let body:any;try{body=await req.json();}catch{return reply({error:"Permintaan tidak valid."},400);}
  const identifier=String(body?.identifier||"").trim().toLowerCase(),password=String(body?.password||"");
  if(!identifier||!password||identifier.length>254||password.length>256)return reply({error:"Username/email dan password wajib diisi."},400);
  const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim();
  const ipHash=await hash(ip),identifierHash=await hash(identifier);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const since=new Date(Date.now()-10*60*1000).toISOString();
  await admin.from("login_attempts").delete().lt("created_at",new Date(Date.now()-24*60*60*1000).toISOString());
  const {count,error:rateError}=await admin.from("login_attempts").select("id",{count:"exact",head:true})
    .eq("ip_hash",ipHash).eq("identifier_hash",identifierHash).eq("succeeded",false).gte("created_at",since);
  if(rateError)return reply({error:"Layanan login sedang bermasalah. Coba lagi nanti."},503);
  if((count||0)>=8)return reply({error:"Terlalu banyak percobaan login. Coba lagi dalam 10 menit."},429);
  const {data:attempt,error:attemptError}=await admin.from("login_attempts").insert({ip_hash:ipHash,identifier_hash:identifierHash,succeeded:false}).select("id").single();
  if(attemptError)return reply({error:"Layanan login sedang bermasalah. Coba lagi nanti."},503);
  let email=identifier;
  if(!identifier.includes("@")){
    const {data:profile}=await admin.from("profiles").select("email").eq("username",identifier).maybeSingle();
    email=profile?.email||"unknown-user@invalid.math-racing";
  }
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await auth.auth.signInWithPassword({email,password});
  if(error||!data.session){await admin.from("login_attempts").update({succeeded:false}).eq("id",attempt.id);return reply({error:"Username/email atau password tidak sesuai."},401);}
  await admin.from("login_attempts").update({succeeded:true}).eq("id",attempt.id);
  return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token,expires_at:data.session.expires_at});
});
