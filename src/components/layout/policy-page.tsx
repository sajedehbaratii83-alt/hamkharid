import { Container } from "./container";

export function PolicyPage({ title, sections }: { title: string; sections: { heading: string; items: string[] }[] }) {
  return (
    <Container className="py-12">
      <article className="mx-auto max-w-3xl space-y-8">
        <h1 className="text-3xl font-extrabold text-brand-900">{title}</h1>
        {sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-bold text-ink">{section.heading}</h2>
            <ul className="list-disc space-y-2 ps-5 leading-8 text-ink">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-sm text-muted">این نسخه نمایشی است و پرداخت‌ها آزمایشی‌اند؛ پول واقعی جابه‌جا نمی‌شود.</p>
      </article>
    </Container>
  );
}
