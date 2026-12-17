import Link from "next/link";
import { SearchX } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/layout/container";

export default function NotFound() {
  return (
    <Container>
      <EmptyState
        icon={SearchX}
        title={fa.states.notFoundTitle}
        description={fa.states.notFoundText}
        action={
          <Link href={routes.home} className={buttonVariants()}>
            {fa.common.backHome}
          </Link>
        }
      />
    </Container>
  );
}
