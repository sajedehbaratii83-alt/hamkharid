/**
 * Image upload checks. Pure (bytes in, verdict out). We NEVER trust the file name or the browser's
 * Content-Type: the type is decided from the first bytes of the file (magic numbers).
 */
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB each
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024; // Vercel functions accept ~4.5 MB request bodies

export type ImageType = { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" };

export function detectImage(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // "RIFF"
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export type UploadRefusal = "too_many" | "too_large" | "total_too_large" | "bad_type";

export function checkUploads(
  files: ReadonlyArray<{ bytes: Uint8Array }>,
): { ok: true; types: ImageType[] } | { ok: false; code: UploadRefusal } {
  if (files.length > MAX_IMAGES) return { ok: false, code: "too_many" };
  let total = 0;
  const types: ImageType[] = [];
  for (const file of files) {
    if (file.bytes.length > MAX_IMAGE_BYTES) return { ok: false, code: "too_large" };
    total += file.bytes.length;
    const type = detectImage(file.bytes);
    if (!type) return { ok: false, code: "bad_type" };
    types.push(type);
  }
  if (total > MAX_TOTAL_BYTES) return { ok: false, code: "total_too_large" };
  return { ok: true, types };
}

/** Object path in the bucket. Built only from our own ids and random hex, never from user text. */
export function imageObjectKey(sellerProfileId: string, randomHex: string, ext: ImageType["ext"]): string {
  if (!/^[0-9a-f-]{36}$/.test(sellerProfileId)) throw new RangeError("bad seller id");
  if (!/^[0-9a-f]{16,64}$/.test(randomHex)) throw new RangeError("bad random part");
  return `products/${sellerProfileId}/${randomHex}.${ext}`;
}

/** After an upload, only accept URLs that really point at the blob store (defense in depth before saving to the DB). */
export function isTrustedBlobUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
