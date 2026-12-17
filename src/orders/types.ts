import type { OrderStatus, OrderType } from "../domain/order";
import type { ShippingAddress } from "../domain/address";

export interface PaymentView {
  id: string;
  status: "initiated" | "verified" | "failed" | "cancelled" | "duplicate";
  amountToman: number;
  createdAt: Date;
}

export interface RefundView {
  id: string;
  amountToman: number;
  reason: string;
  status: "pending" | "succeeded" | "failed";
}

export interface OrderEventView {
  at: Date;
  toStatus: OrderStatus;
  actorRole: string;
  note: string | null;
}

export interface OrderSummary {
  id: string;
  publicCode: string;
  type: OrderType;
  itemTitle: string;
  quantity: number;
  totalToman: number;
  status: OrderStatus;
  sellerName: string;
  createdAt: Date;
  paymentExpiresAt: Date | null;
  /** Only filled in the seller's list. */
  buyerCity: string | null;
}

export interface OrderDetail extends OrderSummary {
  buyerUserId: string;
  sellerProfileId: string;
  groupPurchaseId: string | null;
  requestId: string | null;
  offerId: string | null;
  unitPriceToman: number;
  subtotalToman: number;
  shippingFeeToman: number;
  /** null for the seller until the order is paid (privacy). */
  address: ShippingAddress | null;
  cancelReason: string | null;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  shipment: { carrier: string; trackingCode: string; note: string | null } | null;
  payments: PaymentView[];
  refunds: RefundView[];
  events: OrderEventView[];
}
