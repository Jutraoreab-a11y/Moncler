import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Retour d'un lien reçu par e-mail ou de Google : échange du code contre une session. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = host ? `${req.headers.get("x-forwarded-proto")?.split(",")[0] ?? url.protocol.replace(":", "")}://${host}` : url.origin;
  const code = url.searchParams.get("code");
  const wanted = url.searchParams.get("next") ?? "/compte";
  const next = /^\/(?![\/\\])/.test(wanted) ? wanted : "/compte";
  const { error } = code ? await (await supabaseServer()).auth.exchangeCodeForSession(code) : { error: true };
  // Lien expiré, ou ouvert dans un autre navigateur que celui de la demande
  if (error) return NextResponse.redirect(new URL(`/connexion?lien=1&next=${encodeURIComponent(next)}`, origin));
  return NextResponse.redirect(new URL(next, origin));
}
