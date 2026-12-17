import Link from "next/link";
import { Hammer } from "lucide-react";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "./container";

/** Temporary page for sections built in later phases. */
export function ComingSoon() {
  return (
    <Container>
      <EmptyState
        icon={Hammer}
        title={fa.states.comingSoonTitle}
        description={fa.states.comingSoonText}
        action={
          <Link href={routes.home} className={buttonVariants({ variant: "outline" })}>
            {fa.common.backHome}
          </Link>
        }
      />
    </Container>
  );
}
