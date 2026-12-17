"use client";

import { TriangleAlert } from "lucide-react";
import { fa } from "@/messages/fa";
import { toPersianDigits } from "@/lib/persian";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // The raw error message is never shown to users (it could leak internals).
  return (
    <Container>
      <EmptyState
        icon={TriangleAlert}
        title={fa.states.errorTitle}
        description={fa.states.errorText}
        action={
          <div className="space-y-3">
            <Button onClick={reset}>{fa.common.retry}</Button>
            {error.digest && (
              <p className="text-sm text-muted">
                {fa.states.errorCode}: {toPersianDigits(error.digest)}
              </p>
            )}
          </div>
        }
      />
    </Container>
  );
}
