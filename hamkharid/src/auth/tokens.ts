import { createHash, randomBytes } from "node:crypto";

/** 256-bit random session token (43 URL-safe chars). Only its hash is stored in the DB. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cheap shape check so garbage cookies never reach the database. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
