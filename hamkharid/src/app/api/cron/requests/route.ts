import { NextResponse } from "next/server";
import { createPgAuditSink } from "@/auth/pg-store";
import { isAuthorizedCronRequest } from "@/auth/cron-auth";
import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { expireRequests } from "@/requests/queries";

export const dynamic = "force-dynamic";

/** Persists "expired" for open requests past their deadline. Idempotent; requires Bearer CRON_SECRET. */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), getEnv().CRON_SECRET)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const sql = getDb();
  const ids = await expireRequests(sql, new Date());
  const audit = createPgAuditSink(sql);
  for (const id of ids) {
    await audit.record({ action: "request.expired", at: new Date(), entityType: "request", entityId: id }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, expired: ids.length });
}
