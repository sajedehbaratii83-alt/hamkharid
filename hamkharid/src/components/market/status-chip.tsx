import { Ban, CircleCheck, CircleX, Clock, Hourglass, type LucideIcon } from "lucide-react";
import type { DisplayStatus } from "@/domain/group-buy";
import { fa } from "@/messages/fa";
import { Chip, type ChipTone } from "@/components/ui/chip";

const config: Record<DisplayStatus, { tone: ChipTone; icon: LucideIcon }> = {
  upcoming: { tone: "info", icon: Hourglass },
  active: { tone: "success", icon: Clock },
  threshold_reached: { tone: "success", icon: CircleCheck },
  closed_successful: { tone: "success", icon: CircleCheck },
  expired_failed: { tone: "warning", icon: CircleX },
  cancelled: { tone: "danger", icon: Ban },
  draft: { tone: "neutral", icon: Clock },
};

export function StatusChip({ status }: { status: DisplayStatus }) {
  const { tone, icon } = config[status];
  return (
    <Chip tone={tone} icon={icon}>
      {fa.market.status[status]}
    </Chip>
  );
}
