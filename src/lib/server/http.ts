import "server-only";
import { NextResponse } from "next/server";

const GENERIC = "Une erreur est survenue. Réessayez dans un instant.";
/** Une photo de 2 Mo pèse environ 2,7 Mo une fois encodée : au-delà, la requête est refusée. */
const MAX_BODY = 3_000_000;

interface Options {
  /** Requêtes autorisées par minute et par adresse IP, pour cette route */
  perMinute?: number;
}

/** Enveloppe une route : limite de requêtes, taille, origine, puis erreurs → JSON { error }. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<unknown>, { perMinute = 120 }: Options = {}) {
  const bucket = Symbol("route");
  return async (...args: A) => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      return NextResponse.json({ error: "Mode démo : configurez la base et Stripe (voir README)." }, { status: 503 });
    }
    const req = args[0] instanceof Request ? args[0] : null;
    if (req) {
      if (rateLimited(bucket, clientIp(req), perMinute)) return NextResponse.json({ error: "Trop de tentatives. Patientez une minute." }, { status: 429, headers: { "Retry-After": "60" } });
      if (req.method !== "GET") {
        if (!sameOrigin(req)) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
        if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "Envoi trop volumineux" }, { status: 413 });
      }
    }
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof SyntaxError) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
      const status = (e as { status?: number }).status;
      // Seules nos propres erreurs (fail, HttpError) portent un texte destiné à l'utilisateur.
      if (e instanceof Error && isPublicError(e) && status && status < 500) return NextResponse.json({ error: e.message }, { status });
      logError("api", e);
      return NextResponse.json({ error: GENERIC }, { status: 500 });
    }
  };
}

/** Stripe pose `statusCode`/`type` sur ses erreurs, Supabase un `code` : elles restent côté serveur. */
const isPublicError = (e: Error) => !("type" in e) && !("code" in e);

export const fail = (status: number, message: string) => Object.assign(new Error(message), { status });

/** Erreur de base : les règles métier (raise exception, P0001) sont montrées, le reste est masqué. */
export function dbFail(e: { code?: string; message: string }) {
  if (e.code === "P0001") return fail(400, e.message);
  logError("base", e);
  return fail(400, "Modification refusée. Vérifiez les informations saisies.");
}

/** Journal serveur : message seul, sans pile d'appels ni données personnelles. */
export function logError(where: string, e: unknown) {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "inconnue";
  console.error(`[felor] ${where} : ${m.slice(0, 300)}`);
}

/** Adresse du visiteur : la dernière valeur est celle ajoutée par notre propre proxy. */
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";

/** Un navigateur envoie toujours Origin sur un POST : il doit correspondre au site. */
function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

const hits = new Map<symbol, Map<string, { n: number; reset: number }>>();

function rateLimited(bucket: symbol, key: string, max: number, windowMs = 60_000) {
  const now = Date.now();
  let m = hits.get(bucket);
  if (!m) hits.set(bucket, (m = new Map()));
  if (m.size > 5000) for (const [k, v] of m) if (v.reset < now) m.delete(k);
  const h = m.get(key);
  if (!h || h.reset < now) {
    m.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  return ++h.n > max;
}

// ---- Validation des entrées ----

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const isEmail = (v: unknown): v is string => typeof v === "string" && v.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(v);

/** Texte obligatoire, nettoyé et borné. */
export function text(v: unknown, label: string, max: number, min = 1) {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) throw fail(400, `${label} : à renseigner`);
  if (s.length > max) throw fail(400, `${label} : ${max} caractères maximum`);
  return s;
}

/** Nombre borné. */
export function num(v: unknown, label: string, min: number, max: number) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw fail(400, `${label} : valeur invalide`);
  return v;
}
