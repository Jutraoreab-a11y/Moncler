import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Comparaison à durée constante ; refuse toujours si le secret attendu n'est pas configuré. */
export const secretMatches = (given: string | null, expected: string | undefined) => !!expected && !!given && timingSafeEqual(digest(given), digest(expected));

/** Tâches planifiées : en-tête Authorization: Bearer CRON_SECRET. */
export const isCron = (req: Request) => secretMatches(req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null, process.env.CRON_SECRET);
