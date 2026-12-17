import type { Metadata } from "next";
import { fa } from "@/messages/fa";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: fa.footer.rules, robots: { index: false } };

export default function Page() {
  return <ComingSoon />;
}
