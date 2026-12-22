/** Session : 7 jours sans visite, puis reconnexion. Le jeton d'accès, lui, expire toutes les heures. */
const SESSION_MAX_AGE = 7 * 24 * 3600;

/** @supabase/ssr impose 400 jours : on borne la durée (0 = suppression, à conserver). */
export const sessionCookie = <T extends { maxAge?: number }>(options: T) => ({
  ...options,
  maxAge: Math.min(options.maxAge ?? SESSION_MAX_AGE, SESSION_MAX_AGE),
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
});
