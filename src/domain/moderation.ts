/** What a moderator's "remove" does for each kind of reported item. Pure. */
export type ReportEntity = "group_purchase" | "product" | "seller" | "request" | "offer";
export const REPORT_ENTITIES: readonly ReportEntity[] = ["group_purchase", "product", "seller", "request", "offer"];
export const REPORT_REASONS = ["fraud", "inappropriate", "wrong_info", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportOutcome = "dismiss" | "remove" | "actioned";
export const REPORT_OUTCOMES: readonly ReportOutcome[] = ["dismiss", "remove", "actioned"];

export function isReportEntity(value: string): value is ReportEntity {
  return (REPORT_ENTITIES as readonly string[]).includes(value);
}
export function isReportReason(value: string): value is ReportReason {
  return (REPORT_REASONS as readonly string[]).includes(value);
}
export function isReportOutcome(value: string): value is ReportOutcome {
  return (REPORT_OUTCOMES as readonly string[]).includes(value);
}

/**
 * "Remove" hides the item from the public site and blocks NEW purchases/offers. It never touches money:
 * orders that already exist keep following the normal order lifecycle (refunds are not triggered here).
 * Sellers are handled through verification (suspend); offers are handled through their request. Neither is removed by a report.
 */
export function removalSupported(entity: ReportEntity): boolean {
  return entity !== "seller" && entity !== "offer";
}

/** A request can be removed only while no order exists for it. (The database check also looks for live orders.) */
export function canRemoveRequest(status: string): boolean {
  return status === "open" || status === "offer_selected";
}

export type CancelListingRefusal = "not_cancellable_status" | "has_confirmed_participants" | "has_live_orders";

/** A seller can cancel their own group buy only before any buyer has paid. */
export function checkCancelListing(input: {
  status: string;
  confirmedQuantity: number;
  liveOrders: number;
}): { ok: true } | { ok: false; code: CancelListingRefusal } {
  if (input.status !== "draft" && input.status !== "active") return { ok: false, code: "not_cancellable_status" };
  if (input.liveOrders > 0) return { ok: false, code: "has_live_orders" };
  if (input.confirmedQuantity > 0) return { ok: false, code: "has_confirmed_participants" };
  return { ok: true };
}
