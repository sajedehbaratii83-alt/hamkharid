import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, cspHeaderName, generateNonce, parseCspMode } from "@/lib/csp";

/**
 * Per-request CSP nonce. Default mode is REPORT-ONLY (nothing is blocked, violations show in the browser console)
 * so a missed inline script cannot break the live site; switch with CSP_MODE=enforce after checking the console.
 */
export function middleware(request: NextRequest) {
  const mode = parseCspMode(process.env.CSP_MODE);
  if (mode === "off") return NextResponse.next();

  const nonce = generateNonce();
  const csp = buildCsp({ nonce, isDev: process.env.NODE_ENV !== "production" });
  const name = cspHeaderName(mode);

  // Next.js reads the nonce from the request's CSP header and applies it to its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(name, csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(name, csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|sw.js|manifest.webmanifest|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
