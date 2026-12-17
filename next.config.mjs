/** @type {import('next').NextConfig} */

// Baseline security headers (Phase 1).
// The Content-Security-Policy (with a per-request nonce) is set in src/middleware.ts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self)",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

// Pages and endpoints with personal data must never be stored by browsers or proxies.
const privateNoStore = [{ key: "Cache-Control", value: "private, no-store" }];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Seller image upload goes through a Server Action: 4.5 MB is also Vercel's request-body limit for functions.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/account/:path*", headers: privateNoStore },
      { source: "/admin/:path*", headers: privateNoStore },
      { source: "/checkout/:path*", headers: privateNoStore },
      { source: "/support", headers: privateNoStore },
      { source: "/api/:path*", headers: privateNoStore },
      {
        // The service worker must never be served from a stale cache.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
