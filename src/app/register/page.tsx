import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { fa } from "@/messages/fa";
import { routes } from "@/lib/routes";
import { safeRedirectPath } from "@/auth/redirect";
import { getCurrentSession } from "@/auth/session";
import { LoginForm } from "@/components/auth/login-form";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = { title: "ثبت‌نام", robots: { index: false } };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = safeRedirectPath(rawNext) ?? routes.account;

  if (await getCurrentSession()) redirect(next);

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-md space-y-6">
        <header className="space-y-2 text-center">
          <h1 className="text-3xl font-extrabold text-brand-900">ثبت‌نام</h1>
          <p className="text-muted">اطلاعات حساب خود را کامل کنید.</p>
        </header>
        <LoginForm next={next} mode="register" />
      </div>
    </Container>
  );
}
