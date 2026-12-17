import type { MetadataRoute } from "next";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { routes } from "@/lib/routes";

export const dynamic = "force-dynamic";
const LIMIT = 1000;

/** Public pages only. If the database is unreachable the static pages are still listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getEnv().APP_URL.replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}${routes.groupBuys}`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}${routes.requests}`, changeFrequency: "hourly", priority: 0.8 },
  ];
  try {
    const sql = getDb();
    const [groups, requests, stores] = await Promise.all([
      sql<{ id: string; updated_at: Date }[]>`
        SELECT gp.id, gp.updated_at FROM group_purchases gp
        JOIN products p ON p.id = gp.product_id JOIN seller_profiles sp ON sp.id = p.seller_profile_id
        WHERE gp.status IN ('active', 'threshold_reached') AND gp.is_demo = false AND p.status = 'active' AND sp.verification_status = 'verified'
        ORDER BY gp.updated_at DESC LIMIT ${LIMIT}`,
      sql<{ id: string; updated_at: Date }[]>`
        SELECT id, updated_at FROM buyer_requests WHERE status = 'open' AND is_demo = false ORDER BY updated_at DESC LIMIT ${LIMIT}`,
      sql<{ slug: string; updated_at: Date }[]>`
        SELECT slug, updated_at FROM seller_profiles WHERE verification_status = 'verified' ORDER BY updated_at DESC LIMIT ${LIMIT}`,
    ]);
    for (const g of groups) entries.push({ url: `${base}${routes.groupBuy(g.id)}`, lastModified: g.updated_at, priority: 0.7 });
    for (const r of requests) entries.push({ url: `${base}${routes.request(r.id)}`, lastModified: r.updated_at, priority: 0.5 });
    for (const s of stores) entries.push({ url: `${base}${routes.store(s.slug)}`, lastModified: s.updated_at, priority: 0.5 });
  } catch (error) {
    console.error("[sitemap] database unavailable:", error instanceof Error ? error.name : "unknown");
  }
  return entries;
}
