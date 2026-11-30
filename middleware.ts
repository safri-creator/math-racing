import type { NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { refreshSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const response = await refreshSession(request);
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/admin") || pathname.startsWith("/teacher") || pathname.startsWith("/student")) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return response;
    const { createServerClient } = await import("@supabase/ssr");
    let userResponse = response;
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet: {name:string;value:string;options:CookieOptions}[]) { cookiesToSet.forEach(({name,value,options})=>userResponse.cookies.set(name,value,options)); },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      const login = request.nextUrl.clone(); login.pathname="/login"; login.searchParams.set("next",pathname);
      return NextResponse.redirect(login);
    }
    const roleClient = createServerClient(url, key, { cookies: { getAll: () => request.cookies.getAll(), setAll() {} } });
    const { data: profile } = await roleClient.from("profiles").select("role").eq("id", user.id).single();
    const role = profile?.role;
    const allowed = pathname.startsWith("/admin") ? role==="super_admin" : pathname.startsWith("/teacher") ? role==="teacher"||role==="super_admin" : role==="student";
    if (!allowed) {
      const target= request.nextUrl.clone(); target.pathname=role==="student"?"/student":role==="super_admin"?"/admin":"/teacher";
      return NextResponse.redirect(target);
    }
  }
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
