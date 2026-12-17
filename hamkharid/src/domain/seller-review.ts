/** Seller verification: who can move a seller from which status to which. Pure. */
import type { NotificationKind } from "./notification";

export const SELLER_STATUSES = ["unverified", "pending", "verified", "rejected", "suspended"] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];

export const REVIEW_ACTIONS = ["approve", "reject", "suspend", "reinstate"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export function isReviewAction(value: string): value is ReviewAction {
  return (REVIEW_ACTIONS as readonly string[]).includes(value);
}

const TRANSITIONS: Record<ReviewAction, { from: SellerStatus; to: SellerStatus }> = {
  approve: { from: "pending", to: "verified" },
  reject: { from: "pending", to: "rejected" },
  suspend: { from: "verified", to: "suspended" },
  reinstate: { from: "suspended", to: "verified" },
};

/** The new status, or null when the action is not allowed from the current status. */
export function applyReview(current: SellerStatus, action: ReviewAction): SellerStatus | null {
  const rule = TRANSITIONS[action];
  return rule.from === current ? rule.to : null;
}

/** Rejecting or suspending must always explain why (the seller sees the reason). */
export function reviewNeedsReason(action: ReviewAction): boolean {
  return action === "reject" || action === "suspend";
}

export function reviewNotificationKind(action: ReviewAction): NotificationKind {
  return {
    approve: "seller_verified",
    reject: "seller_rejected",
    suspend: "seller_suspended",
    reinstate: "seller_reinstated",
  }[action] as NotificationKind;
}

/** A seller may (re)submit verification only when they have no live request and are not verified/suspended. */
export function canSubmitVerification(status: SellerStatus | null): boolean {
  return status === null || status === "unverified" || status === "rejected";
}

/** Only verified sellers may publish listings, make offers or fulfil orders. */
export function isSellerActive(status: SellerStatus | null): boolean {
  return status === "verified";
}
