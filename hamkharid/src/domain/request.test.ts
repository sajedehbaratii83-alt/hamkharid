import { describe, expect, it } from "vitest";
import {
  canCancelRequest,
  canModifyOffer,
  canSeeAllOffers,
  canSubmitOffer,
  checkSelectOffer,
  checkSupport,
  demandQuantity,
  evaluateOffer,
  isRequestOpen,
  offerDisplayStatus,
  requestDisplayStatus,
  requestEditPolicy,
  sortOffers,
  statusAfterExpiry,
  type OfferTerms,
  type Viewer,
} from "./request";

const now = new Date("2026-11-10T09:00:00Z");
const future = new Date("2026-11-20T00:00:00Z");
const past = new Date("2026-11-09T00:00:00Z");

describe("request status", () => {
  it("derives waiting / receiving / expired from offers and time", () => {
    expect(requestDisplayStatus({ status: "open", expiresAt: future, activeOfferCount: 0 }, now)).toBe("waiting_offers");
    expect(requestDisplayStatus({ status: "open", expiresAt: future, activeOfferCount: 2 }, now)).toBe("receiving_offers");
    expect(requestDisplayStatus({ status: "open", expiresAt: past, activeOfferCount: 2 }, now)).toBe("expired");
    expect(requestDisplayStatus({ status: "open", expiresAt: now, activeOfferCount: 0 }, now)).toBe("expired");
  });

  it("keeps non-open statuses as they are", () => {
    for (const status of ["offer_selected", "converted_to_order", "expired", "cancelled", "removed"] as const) {
      expect(requestDisplayStatus({ status, expiresAt: past, activeOfferCount: 0 }, now)).toBe(status);
    }
  });

  it("isRequestOpen and statusAfterExpiry agree and are idempotent", () => {
    expect(isRequestOpen({ status: "open", expiresAt: future }, now)).toBe(true);
    expect(isRequestOpen({ status: "open", expiresAt: past }, now)).toBe(false);
    expect(isRequestOpen({ status: "offer_selected", expiresAt: future }, now)).toBe(false);
    expect(statusAfterExpiry({ status: "open", expiresAt: past }, now)).toBe("expired");
    expect(statusAfterExpiry({ status: "open", expiresAt: future }, now)).toBeNull();
    expect(statusAfterExpiry({ status: "expired", expiresAt: past }, now)).toBeNull();
    expect(statusAfterExpiry({ status: "offer_selected", expiresAt: past }, now)).toBeNull();
  });
});

describe("edit policy and cancel", () => {
  it("allows editing everything while there are no offers", () => {
    expect(requestEditPolicy({ status: "open", expiresAt: future, activeOfferCount: 0 }, now)).toEqual({ editable: true, locked: [] });
  });

  it("locks the core requirements once offers exist", () => {
    const policy = requestEditPolicy({ status: "open", expiresAt: future, activeOfferCount: 1 }, now);
    expect(policy.editable).toBe(true);
    expect(policy.locked).toEqual(["title", "categorySlug", "quantity", "unit"]);
  });

  it("does not allow editing closed, selected or expired requests", () => {
    for (const status of ["offer_selected", "converted_to_order", "expired", "cancelled", "removed"] as const) {
      expect(requestEditPolicy({ status, expiresAt: future, activeOfferCount: 0 }, now).editable).toBe(false);
    }
    expect(requestEditPolicy({ status: "open", expiresAt: past, activeOfferCount: 0 }, now).editable).toBe(false);
  });

  it("can cancel only before an order exists", () => {
    expect(canCancelRequest("open")).toBe(true);
    expect(canCancelRequest("offer_selected")).toBe(true);
    expect(canCancelRequest("converted_to_order")).toBe(false);
    expect(canCancelRequest("cancelled")).toBe(false);
    expect(canCancelRequest("expired")).toBe(false);
  });
});

describe("offer visibility and submission rights", () => {
  const viewers: Record<string, Viewer> = {
    guest: { kind: "guest" },
    owner: { kind: "owner" },
    seller: { kind: "seller", verified: true },
    unverified: { kind: "seller", verified: false },
    user: { kind: "user" },
  };

  it("only the owner can see all offers", () => {
    expect(canSeeAllOffers(viewers.owner as Viewer)).toBe(true);
    for (const key of ["guest", "seller", "unverified", "user"]) expect(canSeeAllOffers(viewers[key] as Viewer)).toBe(false);
  });

  it("only a verified seller can submit, never on their own request or a closed one", () => {
    expect(canSubmitOffer({ viewer: viewers.seller as Viewer, isRequestOpen: true })).toEqual({ ok: true });
    expect(canSubmitOffer({ viewer: viewers.owner as Viewer, isRequestOpen: true })).toEqual({ ok: false, code: "own_request" });
    expect(canSubmitOffer({ viewer: viewers.unverified as Viewer, isRequestOpen: true })).toEqual({ ok: false, code: "seller_not_verified" });
    expect(canSubmitOffer({ viewer: viewers.user as Viewer, isRequestOpen: true })).toEqual({ ok: false, code: "not_a_seller" });
    expect(canSubmitOffer({ viewer: viewers.guest as Viewer, isRequestOpen: true })).toEqual({ ok: false, code: "not_a_seller" });
    expect(canSubmitOffer({ viewer: viewers.seller as Viewer, isRequestOpen: false })).toEqual({ ok: false, code: "request_closed" });
  });
});

describe("offer status and modification", () => {
  const base = { status: "submitted" as const, expiresAt: future, isSelectedOffer: false };

  it("is active while valid on an open request", () => {
    expect(offerDisplayStatus(base, "open", now)).toBe("active");
  });

  it("expires by time and closes with the request", () => {
    expect(offerDisplayStatus({ ...base, expiresAt: past }, "open", now)).toBe("expired");
    expect(offerDisplayStatus(base, "offer_selected", now)).toBe("closed");
    expect(offerDisplayStatus(base, "cancelled", now)).toBe("closed");
  });

  it("shows selected / withdrawn / rejected as stored", () => {
    expect(offerDisplayStatus({ ...base, status: "selected", isSelectedOffer: true }, "offer_selected", now)).toBe("selected");
    expect(offerDisplayStatus({ ...base, status: "withdrawn" }, "open", now)).toBe("withdrawn");
    expect(offerDisplayStatus({ ...base, status: "rejected" }, "open", now)).toBe("rejected");
  });

  it("sellers can modify only plainly active offers", () => {
    expect(canModifyOffer({ status: "submitted", expiresAt: future }, "open", now)).toBe(true);
    expect(canModifyOffer({ status: "selected", expiresAt: future }, "offer_selected", now)).toBe(false);
    expect(canModifyOffer({ status: "withdrawn", expiresAt: future }, "open", now)).toBe(false);
    expect(canModifyOffer({ status: "submitted", expiresAt: past }, "open", now)).toBe(false);
    expect(canModifyOffer({ status: "submitted", expiresAt: future }, "offer_selected", now)).toBe(false);
  });
});

describe("evaluateOffer", () => {
  const offer: OfferTerms = {
    tiers: [
      { minQuantity: 10, unitPriceToman: 1_500_000 },
      { minQuantity: 20, unitPriceToman: 1_450_000 },
      { minQuantity: 40, unitPriceToman: 1_380_000 },
    ],
    minQuantity: 10,
    availableQuantity: 50,
    shippingFeeToman: 120_000,
  };

  it("prices by the tier that applies to the demand, shipping added once", () => {
    const e = evaluateOffer(offer, 25);
    expect(e).toEqual({
      eligible: true,
      issues: [],
      quantityUsed: 25,
      unitPriceToman: 1_450_000,
      subtotalToman: 36_250_000,
      shippingFeeToman: 120_000,
      totalToman: 36_370_000,
    });
  });

  it("moves to the next tier exactly at the boundary", () => {
    expect(evaluateOffer(offer, 19).unitPriceToman).toBe(1_500_000);
    expect(evaluateOffer(offer, 20).unitPriceToman).toBe(1_450_000);
    expect(evaluateOffer(offer, 40).unitPriceToman).toBe(1_380_000);
  });

  it("is not eligible below the minimum or above the available quantity, and shows the nearest valid numbers", () => {
    const low = evaluateOffer(offer, 4);
    expect(low.eligible).toBe(false);
    expect(low.issues).toEqual(["below_min"]);
    expect(low.quantityUsed).toBe(10);
    expect(low.unitPriceToman).toBe(1_500_000);

    const high = evaluateOffer(offer, 80);
    expect(high.eligible).toBe(false);
    expect(high.issues).toEqual(["above_available"]);
    expect(high.quantityUsed).toBe(50);
    expect(high.unitPriceToman).toBe(1_380_000);
  });

  it("rejects invalid demand", () => {
    expect(() => evaluateOffer(offer, 0)).toThrow(RangeError);
    expect(() => evaluateOffer(offer, 1.5)).toThrow(RangeError);
  });
});

describe("checkSelectOffer", () => {
  const offer = { status: "submitted" as const, expiresAt: future, version: 3 };
  const ok = { viewer: { kind: "owner" } as Viewer, requestIsOpen: true, offer, seenVersion: 3, evaluation: { eligible: true }, now };

  it("accepts a valid selection", () => {
    expect(checkSelectOffer(ok)).toEqual({ ok: true });
  });

  it("refuses non-owners", () => {
    for (const viewer of [{ kind: "guest" }, { kind: "user" }, { kind: "seller", verified: true }] as Viewer[]) {
      expect(checkSelectOffer({ ...ok, viewer })).toEqual({ ok: false, code: "not_owner" });
    }
  });

  it("refuses a closed request, an inactive offer, a changed offer and an ineligible one", () => {
    expect(checkSelectOffer({ ...ok, requestIsOpen: false })).toEqual({ ok: false, code: "request_not_open" });
    expect(checkSelectOffer({ ...ok, offer: { ...offer, status: "withdrawn" } })).toEqual({ ok: false, code: "offer_not_active" });
    expect(checkSelectOffer({ ...ok, offer: { ...offer, expiresAt: past } })).toEqual({ ok: false, code: "offer_not_active" });
    expect(checkSelectOffer({ ...ok, seenVersion: 2 })).toEqual({ ok: false, code: "offer_changed" });
    expect(checkSelectOffer({ ...ok, evaluation: { eligible: false } })).toEqual({ ok: false, code: "offer_not_eligible" });
  });
});

describe("supporters", () => {
  it("adds supporter quantities to the creator's", () => {
    expect(demandQuantity(10, [3, 2])).toBe(15);
    expect(demandQuantity(10, [])).toBe(10);
  });

  it("owner cannot support their own request; closed requests and bad quantities are refused", () => {
    expect(checkSupport({ isOwner: false, isRequestOpen: true, quantity: 3 })).toEqual({ ok: true });
    expect(checkSupport({ isOwner: true, isRequestOpen: true, quantity: 3 })).toEqual({ ok: false, code: "own_request" });
    expect(checkSupport({ isOwner: false, isRequestOpen: false, quantity: 3 })).toEqual({ ok: false, code: "request_closed" });
    for (const quantity of [0, -1, 1.5, 10_001, Number.NaN]) {
      expect(checkSupport({ isOwner: false, isRequestOpen: true, quantity })).toEqual({ ok: false, code: "quantity_out_of_range" });
    }
  });
});

describe("sortOffers", () => {
  const mk = (id: string, unit: number, total: number, days: number, eligible = true) => ({
    id,
    deliveryDays: days,
    evaluation: { eligible, issues: [], quantityUsed: 1, unitPriceToman: unit, subtotalToman: total, shippingFeeToman: 0, totalToman: total },
  });
  const offers = [mk("a", 100, 900, 7), mk("b", 80, 1000, 3), mk("c", 50, 500, 1, false)];

  it("puts eligible offers first, then sorts by the chosen key", () => {
    expect(sortOffers(offers, "price_asc").map((o) => o.id)).toEqual(["b", "a", "c"]);
    expect(sortOffers(offers, "total_asc").map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(sortOffers(offers, "delivery_asc").map((o) => o.id)).toEqual(["b", "a", "c"]);
  });

  it("does not mutate the input", () => {
    const copy = [...offers];
    sortOffers(offers, "price_asc");
    expect(offers).toEqual(copy);
  });
});
