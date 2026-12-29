// FADMIN : accès interne /internal/* de ce SaaS. Fichier généré depuis le dépôt fadmin (connecteurs/), ne pas le modifier ici.
// Toute la logique est en base (fonctions fadmin_*) : ce fichier vérifie le secret, appelle la base avec la clé serveur et met la réponse au format du contrat.
import { createHash, timingSafeEqual } from "node:crypto";

type Json = Record<string, unknown>;
export type Reglages = { app: string; entree?: string; effacerFichiers?: (id: string) => Promise<void> };
class Refus extends Error {
  statut: number; code: string;
  constructor(statut: number, code: string, message: string) { super(message); this.statut = statut; this.code = code; }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const demarre = Date.now();
let critique: { message: string; at: string } | null = null;

const env = () => ({ url: (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""), cle: process.env.SUPABASE_SERVICE_ROLE_KEY || "" });
const empreinte = (s: string) => createHash("sha256").update(s).digest();
function autorise(req: Request) {
  const secret = process.env.INTERNAL_API_SECRET || "", recu = req.headers.get("authorization") || "";
  return secret.length >= 32 && recu.startsWith("Bearer ") && timingSafeEqual(empreinte(recu.slice(7)), empreinte(secret));
}
const reponse = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

async function serveur(chemin: string, corps: Json): Promise<Json> {
  const { url, cle } = env();
  if (!url || !cle) throw new Refus(503, "not_configured", "Base de données non configurée");
  const r = await fetch(url + chemin, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(7000), headers: { apikey: cle, Authorization: `Bearer ${cle}`, "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const j = (await r.json().catch(() => null)) as Json | null;
  if (r.ok && j) return j;
  if ([400, 403, 404, 409].includes(r.status) && /^PT\d{3}$/.test(String(j?.code))) {
    throw new Refus(r.status, ({ 400: "bad_request", 403: "protected_account", 404: "not_found", 409: "conflict" } as Record<number, string>)[r.status], String(j?.message));
  }
  throw new Error(`Base : réponse ${r.status} ${String(j?.message ?? "").slice(0, 160)}`);
}
const rpc = (nom: string, corps: Json) => serveur(`/rest/v1/rpc/${nom}`, corps);

async function stripe() {
  const cle = process.env.STRIPE_SECRET_KEY;
  if (!cle) return "not_configured";
  try { return (await fetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(3000) })).ok ? "ok" : "down"; } catch { return "down"; }
}
let stripeVu: { le: number; etat: Promise<string> } | null = null;
const etatStripe = () => (stripeVu && Date.now() - stripeVu.le < 5 * 60_000 ? stripeVu : (stripeVu = { le: Date.now(), etat: stripe() })).etat;

export const origine = (req: Request) => {
  const u = new URL(req.url), hote = req.headers.get("x-forwarded-host") || req.headers.get("host") || u.host;
  return `${(req.headers.get("x-forwarded-proto") || u.protocol.replace(":", "")).split(",")[0]}://${hote}`;
};

export async function interne(req: Request, r: Reglages): Promise<Response> {
  const demande = (req.headers.get("x-fadmin-request-id") || "").slice(0, 80);
  const erreur = (statut: number, code: string, message: string) => reponse({ error: { code, message, request_id: demande } }, statut);
  if (!autorise(req)) return erreur(401, "unauthorized", "Accès refusé");
  try {
    const u = new URL(req.url), p = u.searchParams, m = req.method, morceaux = u.pathname.replace(/^\/internal\/?/, "").split("/").filter(Boolean);
    const [quoi, id, action] = morceaux;
    if (m === "GET" && morceaux.length === 1) {
      if (quoi === "health") {
        const t = performance.now();
        const [base, paiement] = await Promise.all([rpc("fadmin_utilisateurs", { p_q: "", p_status: "", p_billing: "", p_page: 1, p_limit: 1 }).then(() => "ok", (e) => { noter(e); return "down"; }), etatStripe()]);
        return reponse({ app: r.app, status: base === "ok" ? "ok" : "degraded", version: (process.env.FAUCON_GIT_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || null, deployed_at: process.env.FAUCON_DEPLOYED_AT || null, latency_ms: Math.round(performance.now() - t),
          uptime_seconds: Math.round((Date.now() - demarre) / 1000), db_status: base, stripe_status: paiement, last_critical_error: critique, checked_at: new Date().toISOString() });
      }
      if (quoi === "metrics") {
        const range = p.get("range") || "24h";
        return reponse({ app: r.app, range, ...(await rpc("fadmin_mesures", { p_range: range })), generated_at: new Date().toISOString() });
      }
      if (quoi === "users") {
        const entier = (n: string, defaut: number, max: number) => Math.min(max, Math.max(1, Math.floor(Number(p.get(n))) || defaut));
        const page = entier("page", 1, 100_000), limit = entier("limit", 25, 100);
        return reponse({ app: r.app, page, limit, ...(await rpc("fadmin_utilisateurs", { p_q: (p.get("q") || "").slice(0, 200), p_status: p.get("status") || "", p_billing: p.get("billing_status") || "", p_page: page, p_limit: limit })) });
      }
    }
    const ecrit = quoi === "users" && ((m === "POST" && morceaux.length === 3 && (action === "toggle-status" || action === "impersonate")) || (m === "DELETE" && morceaux.length === 2));
    if (!ecrit) return erreur(404, "not_found", "Adresse inconnue");
    if (!UUID.test(id)) return erreur(400, "bad_request", "Identifiant de compte invalide");
    const acteur = (req.headers.get("x-fadmin-actor") || "").trim().slice(0, 200), cle = (req.headers.get("idempotency-key") || "").trim();
    const c = ((await req.json().catch(() => null)) || {}) as Json, raison = String(c.reason ?? "").trim().slice(0, 1000);
    if (!UUID.test(cle) || !demande || !acteur) return erreur(400, "bad_request", "En-têtes manquants : X-Fadmin-Actor, X-Fadmin-Request-Id, Idempotency-Key");
    if (!raison) return erreur(400, "bad_request", "Motif manquant");
    const commun = { p_id: id, p_raison: raison, p_acteur: acteur, p_demande: demande, p_cle: cle };
    if (action === "toggle-status") return reponse({ app: r.app, ...(await rpc("fadmin_statut", { ...commun, p_statut: String(c.target_status ?? ""), p_fermer: c.revoke_sessions === true })) });
    if (action === "impersonate") {
      const duree = Math.min(900, Math.max(60, Math.floor(Number(c.ttl_seconds)) || 900));
      const { email, audit_ref } = await rpc("fadmin_acces", commun);
      const l = await serveur("/auth/v1/admin/generate_link", { type: "magiclink", email, create_user: false, session_ttl: duree });
      // Sans limite de durée côté serveur de connexion, on refuse : jamais de session illimitée.
      if (l.session_ttl !== duree || !l.hashed_token) return erreur(501, "not_supported", "Accès de 15 minutes pas encore disponible : le moteur FAUCONDEV doit être mis à jour");
      return reponse({ app: r.app, user_id: id, impersonation_url: `${origine(req)}${r.entree || "/acces-support"}?jeton=${l.hashed_token}`, expires_at: new Date(Date.now() + duree * 1000).toISOString(), audit_ref });
    }
    const mode = String(c.mode ?? ""), fait = await rpc("fadmin_supprimer", { ...commun, p_mode: mode });
    if (mode === "anonymize" && r.effacerFichiers) await r.effacerFichiers(id).catch(noter);
    return reponse({ app: r.app, ...fait });
  } catch (e) {
    if (e instanceof Refus) return erreur(e.statut, e.code, e.message);
    noter(e);
    return erreur(500, "internal_error", "Erreur du serveur");
  }
}
function noter(e: unknown) {
  const message = (e instanceof Error ? e.message : String(e)).slice(0, 200);
  critique = { message, at: new Date().toISOString() };
  console.error("FADMIN :", message);
}

/** Efface les fichiers rangés sous « <id du compte>/ » dans chaque espace de stockage donné. */
export const effacerDossiers = (espaces: string[]) => async (id: string) => {
  const { url, cle } = env(), h = { apikey: cle, Authorization: `Bearer ${cle}`, "Content-Type": "application/json" };
  const parcourir = async (espace: string, prefixe: string, fond = 0): Promise<string[]> => {
    const r = await fetch(`${url}/storage/v1/object/list/${espace}`, { method: "POST", headers: h, body: JSON.stringify({ prefix: prefixe, limit: 1000, offset: 0 }) });
    if (!r.ok) throw new Error(`Fichiers ${espace} : réponse ${r.status}`);
    const l = (await r.json()) as { name: string; id: string | null }[];
    return (await Promise.all(l.map((x) => (x.id ? [`${prefixe}/${x.name}`] : fond < 3 ? parcourir(espace, `${prefixe}/${x.name}`, fond + 1) : [])))).flat();
  };
  for (const e of espaces) {
    const noms = await parcourir(e, id);
    if (!noms.length) continue;
    const r = await fetch(`${url}/storage/v1/object/${e}`, { method: "DELETE", headers: h, body: JSON.stringify({ prefixes: noms }) });
    if (!r.ok) throw new Error(`Fichiers ${e} : réponse ${r.status}`);
  }
};

const JETON = /^[A-Za-z0-9_-]{20,200}$/;
/** Arrivée d'un accès de 15 minutes. Le jeton ne sert qu'une fois et ne vit que 2 minutes. */
export async function ouvrirSession(req: Request): Promise<Json | null> {
  const jeton = new URL(req.url).searchParams.get("jeton") || "", { url } = env();
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || env().cle;
  if (!JETON.test(jeton)) return null;
  const r = await fetch(`${url}/auth/v1/verify`, { method: "POST", cache: "no-store", headers: { apikey: cle, "Content-Type": "application/json" }, body: JSON.stringify({ type: "magiclink", token_hash: jeton }) });
  const s = (await r.json().catch(() => null)) as Json | null;
  return r.ok && s?.access_token ? s : null;
}
export const versPage = (req: Request, chemin: string, s: Json | null = null) => new Response(null, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
  Location: origine(req) + chemin + (s ? "#" + new URLSearchParams({ access_token: String(s.access_token), refresh_token: String(s.refresh_token), expires_in: String(s.expires_in), expires_at: String(s.expires_at), token_type: "bearer", type: "magiclink" }) : "") } });
