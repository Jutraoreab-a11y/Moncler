import { ouvrirSession, versPage } from "@/lib/fadmin";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
// Accès de 15 minutes ouvert depuis FADMIN : la session est posée dans les cookies, comme après une connexion normale.
export async function GET(req: Request) {
  const s = await ouvrirSession(req);
  if (!s) return versPage(req, "/");
  const { error } = await (await supabaseServer()).auth.setSession({ access_token: String(s.access_token), refresh_token: String(s.refresh_token) });
  return versPage(req, error ? "/" : "/compte");
}
