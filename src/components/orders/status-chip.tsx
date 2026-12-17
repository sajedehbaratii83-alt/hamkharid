import { Ban, CircleCheck, Clock, PackageCheck, RotateCcw, Truck, Wallet, type LucideIcon } from "lucide-react";
import type { OrderStatus } from "@/domain/order";
import { fa } from "@/messages/fa";
import { Chip, type ChipTone } from "@/components/ui/chip";

const config: Record<OrderStatus, { tone: ChipTone; icon: LucideIcon }> = {
  pending_payment: { tone: "warning", icon: Wallet },
  awaiting_group: { tone: "info", icon: Clock },
  paid: { tone: "success", icon: CircleCheck },
  processing: { tone: "info", icon: PackageCheck },
  shipped: { tone: "info", icon: Truck },
  delivered: { tone: "success", icon: PackageCheck },
  completed: { tone: "success", icon: CircleCheck },
  cancelled: { tone: "neutral", icon: Ban },
  refund_pending: { tone: "warning", icon: RotateCcw },
  refunded: { tone: "neutral", icon: RotateCcw },
  expired: { tone: "neutral", icon: Clock },
};

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  const { tone, icon } = config[status];
  return (
    <Chip tone={tone} icon={icon}>
      {fa.orders.status[status]}
    </Chip>
  );
}
