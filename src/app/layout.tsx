import type { ReactNode } from "react";
import { cookies } from "next/headers";
import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";
import { fa } from "@/messages/fa";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { SkipLink } from "@/components/layout/skip-link";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { SessionProvider } from "@/components/auth/session-provider";
import { THEME_COOKIE, parseTheme, themeClass } from "@/lib/theme";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-vazirmatn",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: fa.brand.title, template: `%s | ${fa.brand.name}` },
  description: fa.brand.description,
  applicationName: fa.brand.name,
  openGraph: { type: "website", locale: "fa_IR", siteName: fa.brand.name },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0A5B42" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1613" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The chosen theme is a cookie, so the very first paint already has the right colors (no flash).
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} ${themeClass(theme)}`.trim()} suppressHydrationWarning>
      <body>
        <SessionProvider>
          <SkipLink />
          <Header />
          <main id="main" className="min-h-[60vh]">
            {children}
          </main>
          <Footer />
        </SessionProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
