import type { MetadataRoute } from "next";

// Rendered on each request (not at build time): the build must not depend on database/secret variables.
export const dynamic = "force-dynamic";

/** Only the public address is needed here, so read just APP_URL (never validate the whole environment for robots.txt). */
function publicBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  try {
    if (raw) return new URL(raw).origin;
  } catch {
    // fall through to the default below
  }
  return "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  const base = publicBaseUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/account", "/checkout", "/support", "/dev", "/design-system"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
