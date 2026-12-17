import { describe, expect, it } from "vitest";
import { canRemoveRequest, checkCancelListing, isReportEntity, isReportOutcome, isReportReason, removalSupported } from "./moderation";

describe("moderation", () => {
  it("removal is supported for listings, products and requests but not sellers", () => {
    expect(removalSupported("group_purchase")).toBe(true);
    expect(removalSupported("product")).toBe(true);
    expect(removalSupported("request")).toBe(true);
    expect(removalSupported("seller")).toBe(false);
    expect(removalSupported("offer")).toBe(false);
    expect(isReportEntity("offer")).toBe(true); // the database accepts offer reports, so the admin list must show them
  });
  it("a request that already became an order cannot be removed", () => {
    expect(canRemoveRequest("open")).toBe(true);
    expect(canRemoveRequest("offer_selected")).toBe(true);
    expect(canRemoveRequest("converted_to_order")).toBe(false);
    expect(canRemoveRequest("removed")).toBe(false);
  });
  it("guards unknown input", () => {
    expect(isReportEntity("order")).toBe(false);
    expect(isReportReason("spam")).toBe(false);
    expect(isReportOutcome("delete_user")).toBe(false);
    expect(isReportOutcome("remove")).toBe(true);
  });
});

describe("checkCancelListing", () => {
  it("allows an untouched active listing", () => {
    expect(checkCancelListing({ status: "active", confirmedQuantity: 0, liveOrders: 0 })).toEqual({ ok: true });
    expect(checkCancelListing({ status: "draft", confirmedQuantity: 0, liveOrders: 0 })).toEqual({ ok: true });
  });
  it("refuses once money or orders are involved", () => {
    expect(checkCancelListing({ status: "active", confirmedQuantity: 2, liveOrders: 0 })).toEqual({ ok: false, code: "has_confirmed_participants" });
    expect(checkCancelListing({ status: "active", confirmedQuantity: 0, liveOrders: 1 })).toEqual({ ok: false, code: "has_live_orders" });
    expect(checkCancelListing({ status: "threshold_reached", confirmedQuantity: 0, liveOrders: 0 })).toEqual({ ok: false, code: "not_cancellable_status" });
    expect(checkCancelListing({ status: "closed_successful", confirmedQuantity: 0, liveOrders: 0 })).toEqual({ ok: false, code: "not_cancellable_status" });
  });
});
