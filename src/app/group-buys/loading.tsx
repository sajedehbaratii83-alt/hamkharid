import { fa } from "@/messages/fa";
import { Skeleton } from "@/components/ui/skeleton";
import { Container } from "@/components/layout/container";

export default function Loading() {
  return (
    <Container className="space-y-6 py-8" role="status" aria-live="polite">
      <span className="sr-only">{fa.common.loading}</span>
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-24" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-80" />
        ))}
      </div>
    </Container>
  );
}
