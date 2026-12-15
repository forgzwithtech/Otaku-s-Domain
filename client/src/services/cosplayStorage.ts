import { supabase } from "../lib/supabase";

const BUCKET = "cosplay-entries";
const MAX_RAW_BYTES = 15 * 1024 * 1024; // refuse absurd originals before compressing
const MAX_EDGE = 1600;

async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process image.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image compression failed."))), "image/webp", 0.86)
  );
}

/**
 * Compresses (max 1600px, WebP) and uploads into  cosplay-entries/<userId>/...
 * The folder MUST be the user's id - the Supabase storage policy and the API both check it.
 */
export async function uploadCosplayImage(file: File, userId: string, kind: "photo" | "reference" | "gallery"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Only image files are allowed.");
  if (file.size > MAX_RAW_BYTES) throw new Error("That image is over 15MB. Pick a smaller one.");

  const blob = await compress(file);
  const path = `${userId}/${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.webp`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);

  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
