import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = { title: fa.help.title, description: fa.help.intro };

export default function HelpPage() {
  const t = fa.help;
  return (
    <Container className="py-12">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-extrabold text-brand-900">{t.title}</h1>
          <p className="text-lg text-muted">{t.intro}</p>
        </header>

        {t.sections.map((section) => (
          <section key={section.id} aria-labelledby={section.id} className="space-y-3">
            <h2 id={section.id} className="text-xl font-extrabold text-brand-900">
              {section.title}
            </h2>
            <Card>
              <ol className="list-decimal space-y-2 ps-6">
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </Card>
          </section>
        ))}

        <section aria-labelledby="faq" className="space-y-3">
          <h2 id="faq" className="text-xl font-extrabold text-brand-900">
            {t.faqTitle}
          </h2>
          <div className="space-y-3">
            {t.faq.map((item) => (
              <details key={item.q} className="group rounded-card border border-line bg-surface p-4">
                <summary className="cursor-pointer font-bold">{item.q}</summary>
                <p className="mt-3 text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">{t.supportCta}</p>
          <Link href={routes.support} className={buttonVariants({ variant: "outline" })}>
            {t.supportButton}
          </Link>
        </Card>
      </div>
    </Container>
  );
}
