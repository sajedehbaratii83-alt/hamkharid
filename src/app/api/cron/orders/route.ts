import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/auth/cron-auth";
import { getEnv } from "@/lib/env";
import { runOrderMaintenance } from "@/orders/service";

export const dynamic = "force-dynamic";

/** Daily: settle closed groups, expire unpaid orders, complete delivered orders, send queued refunds. Idempotent. */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await runOrderMaintenance()) });
}
