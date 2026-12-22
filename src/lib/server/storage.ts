import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_BYTES = 2_000_000;

/** Le contenu réel doit correspondre au type annoncé (signature des premiers octets). */
function isImage(b: Buffer, type: string) {
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
}

/** Enregistre une image envoyée en data URL dans le bucket public « bouquets ». */
export async function uploadDataUrl(db: SupabaseClient, path: string, dataUrl: string) {
  if (typeof dataUrl !== "string" || dataUrl.length > MAX_BYTES * 1.4) throw Object.assign(new Error("Image trop lourde (2 Mo maximum)"), { status: 413 });
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw Object.assign(new Error("Image invalide (JPEG, PNG ou WebP)"), { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > MAX_BYTES) throw Object.assign(new Error("Image trop lourde (2 Mo maximum)"), { status: 413 });
  if (!isImage(bytes, m[1])) throw Object.assign(new Error("Image invalide (JPEG, PNG ou WebP)"), { status: 400 });
  const { error } = await db.storage.from("bouquets").upload(path, bytes, { contentType: m[1], upsert: true });
  if (error) throw error;
  return db.storage.from("bouquets").getPublicUrl(path).data.publicUrl;
}
