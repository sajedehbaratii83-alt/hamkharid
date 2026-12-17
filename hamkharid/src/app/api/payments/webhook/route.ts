import { NextResponse } from "next/server";
import { handleWebhook } from "@/orders/service";

export const dynamic = "force-dynamic";

/**
 * Payment provider webhook. The body is read RAW (the signature is computed over the exact bytes).
 * The response never reveals why a request was refused (only the status code).
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const result = await handleWebhook(rawBody, request.headers.get("x-signature"));
  return NextResponse.json(result.body, { status: result.status });
}
