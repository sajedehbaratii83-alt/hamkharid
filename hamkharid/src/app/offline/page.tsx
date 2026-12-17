import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { fa } from "@/messages/fa";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = {
  title: fa.states.offlineTitle,
  robots: { index: false },
};

export default function OfflinePage() {
  return (
    <Container>
      <EmptyState
        icon={WifiOff}
        title={fa.states.offlineTitle}
        description={fa.states.offlineText}
      />
    </Container>
  );
}
