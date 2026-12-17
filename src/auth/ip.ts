import { isIP } from "node:net";

interface HeaderReader {
  get(name: string): string | null;
}

/**
 * Best-effort client IP for rate limiting.
 * On Vercel the platform sets x-forwarded-for itself (client-supplied values are
 * replaced), so the first entry is trustworthy there. Behind any other proxy this
 * must be reviewed.
 */
export function getClientIp(headers: HeaderReader): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded && isIP(forwarded)) return forwarded;
  const real = headers.get("x-real-ip")?.trim();
  if (real && isIP(real)) return real;
  return "unknown";
}
