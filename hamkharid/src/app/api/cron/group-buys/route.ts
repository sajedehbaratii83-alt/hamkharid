import { NextResponse } from "next/server";
import { createPgAuditSink } from "@/auth/pg-store";
import { isAuthorizedCronRequest } from "@/auth/cron-auth";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { settleExpiredGroupBuys } from "@/marketplace/queries";

export const dynamic = "force-dynamic";

/**
 * Persists the final status of group purchases whose deadline has passed
 * (closed_successful / expired_failed). Idempotent. Status only: refunds and
 * payments are handled in a later phase, once the payment rules are approved.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const sql = getDb();
  const now = new Date();
  const settled = await settleExpiredGroupBuys(sql, now);

  const audit = createPgAuditSink(sql);
  for (const item of settled) {
    await audit
      .record({
        action: `group_buy.${item.status}`,
        at: now,
        entityType: "group_purchase",
        entityId: item.id,
      })
      .catch(() => undefined);
  }
  return NextResponse.json({ ok: true, settled: settled.length });
}
