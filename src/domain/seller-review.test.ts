import { describe, expect, it } from "vitest";
import { REVIEW_ACTIONS, SELLER_STATUSES, applyReview, canSubmitVerification, isSellerActive, reviewNeedsReason, reviewNotificationKind } from "./seller-review";

describe("applyReview", () => {
  it("allows exactly the four legal moves", () => {
    expect(applyReview("pending", "approve")).toBe("verified");
    expect(applyReview("pending", "reject")).toBe("rejected");
    expect(applyReview("verified", "suspend")).toBe("suspended");
    expect(applyReview("suspended", "reinstate")).toBe("verified");
  });
  it("refuses every other combination", () => {
    let legal = 0;
    for (const s of SELLER_STATUSES) for (const a of REVIEW_ACTIONS) if (applyReview(s, a) !== null) legal++;
    expect(legal).toBe(4);
    expect(applyReview("unverified", "approve")).toBeNull(); // cannot verify without a submitted request
    expect(applyReview("rejected", "approve")).toBeNull(); // must resubmit first
    expect(applyReview("verified", "approve")).toBeNull();
    expect(applyReview("suspended", "approve")).toBeNull();
  });
});

describe("rules", () => {
  it("reject and suspend need a reason", () => {
    expect(reviewNeedsReason("reject")).toBe(true);
    expect(reviewNeedsReason("suspend")).toBe(true);
    expect(reviewNeedsReason("approve")).toBe(false);
    expect(reviewNeedsReason("reinstate")).toBe(false);
  });
  it("maps every action to a notification kind", () => {
    expect(reviewNotificationKind("approve")).toBe("seller_verified");
    expect(reviewNotificationKind("reject")).toBe("seller_rejected");
    expect(reviewNotificationKind("suspend")).toBe("seller_suspended");
    expect(reviewNotificationKind("reinstate")).toBe("seller_reinstated");
  });
  it("only never-registered or rejected sellers may submit; only verified is active", () => {
    expect(canSubmitVerification(null)).toBe(true);
    expect(canSubmitVerification("rejected")).toBe(true);
    expect(canSubmitVerification("unverified")).toBe(true);
    expect(canSubmitVerification("pending")).toBe(false);
    expect(canSubmitVerification("verified")).toBe(false);
    expect(canSubmitVerification("suspended")).toBe(false);
    expect(isSellerActive("verified")).toBe(true);
    for (const s of ["pending", "rejected", "suspended", "unverified"] as const) expect(isSellerActive(s)).toBe(false);
    expect(isSellerActive(null)).toBe(false);
  });
});
