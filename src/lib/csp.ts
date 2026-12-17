/**
 * Content-Security-Policy builder. Pure (no Next.js imports) so it is unit-tested and usable in middleware.
 *
 * Notes:
 * - Scripts: only our own bundle + the per-request nonce (`strict-dynamic` lets Next load its chunks).
 * - Styles keep 'unsafe-inline' because Next/React inject inline style attributes; styles cannot run code.
 * - `form-action` is deliberately NOT set: Chrome also applies it to the redirect that follows a form POST, and
 *   the payment flow redirects to an external gateway after a Server Action.
 */
export type CspMode = "off" | "report-only" | "enforce";

export function parseCspMode(value: string | undefined): CspMode {
  return value === "off" || value === "enforce" ? value : "report-only";
}

export function cspHeaderName(mode: Exclude<CspMode, "off">): string {
  return mode === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}

/** 128 random bits, base64. Works in the Edge runtime (Web Crypto). */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function buildCsp(input: { nonce: string; isDev: boolean }): string {
  if (!/^[A-Za-z0-9+/=]{16,}$/.test(input.nonce)) throw new RangeError("invalid nonce");
  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${input.nonce}' 'strict-dynamic'${input.isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
    "font-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ];
  if (!input.isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
