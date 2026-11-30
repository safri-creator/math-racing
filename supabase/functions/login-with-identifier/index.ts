// Secure username-or-email login. Password verification is delegated to Supabase Auth.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
async function sha256(value:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply({error:"Konfigurasi login server belum lengkap."},500);
 let input:any;try{input=await req.json();}catch{return reply({error:"Permintaan tidak valid."},400);}
 const identifier=String(input?.identifier||"").trim().toLowerCase(),password=String(input?.password||"");
 if(!identifier||!password||identifier.length>254||password.length>256)return reply({error:"Username/email dan password wajib diisi."},400);
 const ip=(req.headers.get("x-forwarded-for")||req.headers.get("cf-connecting-ip")||"unknown").split(",")[0].trim();
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const key=await sha256(ip+"|"+identifier);
 const{data:allowed,error:rateError}=await admin.rpc("consume_v2_login_attempt",{p_identifier_hash:key});
 if(rateError)return reply({error:"Layanan login sementara tidak tersedia."},503);
 if(!allowed)return reply({error:"Terlalu banyak percobaan. Coba lagi setelah 15 menit."},429);
 let email=identifier;
 if(!identifier.includes("@")){
  const{data:profile,error}=await admin.from("profiles").select("email").eq("username",identifier).maybeSingle();
  if(error||!profile?.email)return reply({error:"Username/email atau password salah."},401);
  email=profile.email;
 }
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const{data,error}=await auth.auth.signInWithPassword({email,password});
 if(error||!data.session)return reply({error:"Username/email atau password salah."},401);
 return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token,expires_in:data.session.expires_in,token_type:data.session.token_type});
});
