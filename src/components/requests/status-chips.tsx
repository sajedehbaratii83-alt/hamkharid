import { Ban, CircleCheck, CircleX, Clock, Hourglass, Inbox, ShoppingBag, type LucideIcon } from "lucide-react";
import type { OfferDisplayStatus, RequestDisplayStatus } from "@/domain/request";
import { fa } from "@/messages/fa";
import { Chip, type ChipTone } from "@/components/ui/chip";

const requestConfig: Record<RequestDisplayStatus, { tone: ChipTone; icon: LucideIcon }> = {
  waiting_offers: { tone: "warning", icon: Hourglass },
  receiving_offers: { tone: "success", icon: Inbox },
  offer_selected: { tone: "info", icon: CircleCheck },
  converted_to_order: { tone: "success", icon: ShoppingBag },
  expired: { tone: "neutral", icon: Clock },
  cancelled: { tone: "danger", icon: Ban },
  removed: { tone: "danger", icon: CircleX },
};

export function RequestStatusChip({ status }: { status: RequestDisplayStatus }) {
  const { tone, icon } = requestConfig[status];
  return (
    <Chip tone={tone} icon={icon}>
      {fa.requests.status[status]}
    </Chip>
  );
}

const offerConfig: Record<OfferDisplayStatus, ChipTone> = {
  active: "success",
  selected: "info",
  accepted: "success",
  withdrawn: "neutral",
  rejected: "danger",
  expired: "neutral",
  closed: "neutral",
};

export function OfferStatusChip({ status }: { status: OfferDisplayStatus }) {
  return <Chip tone={offerConfig[status]}>{fa.requests.offerStatus[status]}</Chip>;
}
