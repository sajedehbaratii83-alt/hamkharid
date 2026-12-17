import type { ReactNode } from "react";
import { Illustration } from "@/components/ui/illustration";

type IllustrationName = Parameters<typeof Illustration>[0]["name"];

/** Soft green banner with the page title/text on the start side and an illustration on the end side. */
export function PageHero({
  title,
  text,
  illustration,
  children,
}: {
  title: string;
  text: string;
  illustration: IllustrationName;
  children?: ReactNode;
}) {
  return (
    <header className="relative overflow-hidden rounded-card border border-line bg-gradient-to-b from-brand-50 to-cream p-6 shadow-soft sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -end-16 -top-16 size-64 rounded-full bg-brand-100 opacity-70 blur-3xl" />
      <div className="relative grid items-center gap-6 md:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">
          <h1 className="text-3xl font-extrabold leading-snug text-brand-900 sm:text-4xl">{title}</h1>
          <p className="max-w-xl text-lg text-muted">{text}</p>
          {children}
        </div>
        <Illustration name={illustration} priority className="mx-auto max-h-56 w-auto" />
      </div>
    </header>
  );
}
