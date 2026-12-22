import "server-only";
import { logError } from "./http";

/**
 * Notifications : e-mail par la messagerie FAUCONDEV du projet (à défaut Resend), SMS via Twilio (facultatif).
 * Le contenu des messages n'est jamais journalisé (données personnelles).
 */
export async function notifyCustomer(to: string, subject: string, text: string) {
  try {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.match(/^(https?:\/\/[^/]+)\/s\/([\w-]+)/);
    if (base && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const res = await fetch(`${base[1]}/messages/v1/${base[2]}/send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "email", to, subject, body: text, from_name: "Felor" }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return { sent: true };
      logError("e-mail", { message: `FAUCONDEV ${res.status}` });
    }
    const key = process.env.RESEND_API_KEY;
    const from = process.env.FELOR_FROM_EMAIL;
    if (!key || !from) return { sent: false };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) logError("e-mail", { message: `Resend ${res.status}` });
    return { sent: res.ok };
  } catch (e) {
    // Un e-mail en échec ne doit jamais bloquer une commande ou un paiement
    logError("e-mail", e);
    return { sent: false };
  }
}

/** Même canal pour les ateliers et l'équipe. */
export const notifyEmail = notifyCustomer;

/** Numéro français → format international E.164 (06 12 34 56 78 → +33612345678). */
export function toE164(phone: string) {
  const d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.startsWith("00")) return `+${d.slice(2)}`;
  if (d.startsWith("0")) return `+33${d.slice(1)}`;
  return d;
}

/** SMS (alertes atelier : proposition, rappel, urgence). Twilio si configuré. */
export async function sendSms(phone: string | null | undefined, text: string) {
  if (!phone) return { sent: false };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) return { sent: false };
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: toE164(phone), From: from, Body: text.slice(0, 600) }),
  });
  if (!res.ok) logError("sms", { message: `Twilio ${res.status}` });
  return { sent: res.ok };
}
