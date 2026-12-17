import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/auth/session";
import { getClientIp } from "@/auth/ip";
import { createPgRateLimiter } from "@/auth/pg-store";
import { getDb } from "@/db/client";
import { parseEvent } from "@/domain/events";
import { recordEvent } from "@/events/queries";

export const dynamic = "force-dynamic";
const MAX_BODY_BYTES = 1024;

/**
 * Records one product-analytics event. Fire-and-forget from the browser: always answers 204 for valid input
 * and never reveals anything. Invalid input -> 400; flood -> 429. No IP is stored (only used for the rate limit).
 */
export async function POST(request: NextRequest) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const event = parseEvent(json);
  if (!event) return new NextResponse(null, { status: 400 });

  try {
    const ip = getClientIp(request.headers);
    const limit = await createPgRateLimiter(getDb()).hit(`events:ip:${ip}`, { limit: 120, windowSec: 600 }, new Date());
    if (!limit.allowed) return new NextResponse(null, { status: 429 });
    const session = await getCurrentSession();
    await recordEvent(getDb(), event, session?.user.id ?? null);
  } catch (error) {
    console.error("[events] failed:", error instanceof Error ? error.name : "unknown");
    // Analytics must never break the page: still answer 204.
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
