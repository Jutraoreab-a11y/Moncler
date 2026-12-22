import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sessionCookie } from "@/lib/supabase/session";

/**
 * Rafraîchit la session Supabase et protège les espaces par rôle.
 * Inactif en mode démo (pas de NEXT_PUBLIC_SUPABASE_URL).
 */
const GUARDS: [string, ("customer" | "florist" | "admin")[]][] = [
  ["/admin", ["admin"]],
  ["/pro/fiches", ["florist", "admin"]],
  ["/pro/boutique", ["florist", "admin"]],
  ["/compte", ["customer", "admin"]],
];

export async function middleware(req: NextRequest) {
  // HTTPS obligatoire sur l'adresse publique (nom de domaine, sans port) ; les appels internes de
  // l'hébergeur (contrôle de démarrage, tâches planifiées) restent en http
  if (req.headers.get("x-forwarded-proto") === "http") {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host && /\.[a-z]{2,}$/i.test(host)) return NextResponse.redirect(`https://${host}${req.nextUrl.pathname}${req.nextUrl.search}`, 308);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || process.env.NEXT_PUBLIC_DEMO_MODE === "true") return NextResponse.next();

  const path = req.nextUrl.pathname;
  const guard = GUARDS.find(([p]) => path.startsWith(p)) ?? (path === "/pro" ? ["/pro", ["florist", "admin"]] as const : null);
  if (!guard) return NextResponse.next();

  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, sessionCookie(options)));
      },
    },
  });
  const { data } = await sb.auth.getUser();
  if (!data.user) {
    const to = req.nextUrl.clone();
    to.pathname = "/connexion";
    to.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(to);
  }
  const { data: profile } = await sb.from("users").select("role").eq("id", data.user.id).single();
  if (!profile || !(guard[1] as readonly string[]).includes(profile.role)) {
    const to = req.nextUrl.clone();
    to.pathname = profile?.role === "florist" ? "/pro" : path.startsWith("/pro") ? "/pro/rejoindre" : profile ? "/compte" : "/connexion";
    to.search = "";
    return NextResponse.redirect(to);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
