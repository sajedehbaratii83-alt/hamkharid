import { randomBytes } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U

/** Human-friendly order code, e.g. "HK-7F3Q9ZKD". Random, so it cannot be guessed or counted. */
export function generatePublicCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (const byte of bytes) code += ALPHABET.charAt(byte % 32);
  return `HK-${code}`;
}

export function isPublicCode(value: string): boolean {
  return /^HK-[0-9A-HJKMNP-TV-Z]{8}$/.test(value);
}
