import "server-only";
import { getEnv } from "@/lib/env";

export interface ImageStorage {
  /** Store the bytes publicly and return the https URL. */
  put(input: { key: string; bytes: Uint8Array; contentType: string }): Promise<{ url: string }>;
}

/**
 * The storage vendor is an adapter behind this interface (like SMS and payments).
 * Returns null when no storage is configured: the seller form then hides the image upload (fail closed).
 * Files are NEVER written to the server's disk (it is ephemeral on Vercel).
 */
export function getImageStorage(): ImageStorage | null {
  const token = getEnv().BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  return {
    async put({ key, bytes, contentType }) {
      const { put } = await import("@vercel/blob");
      const result = await put(key, Buffer.from(bytes), { access: "public", contentType, token, addRandomSuffix: false });
      return { url: result.url };
    },
  };
}
