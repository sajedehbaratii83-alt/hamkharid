import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";
import { fa } from "@/messages/fa";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { SkipLink } from "@/components/layout/skip-link";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";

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
  themeColor: "#0A5B42",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body>
        <SkipLink />
        <Header />
        <main id="main" className="min-h-[60vh]">
          {children}
        </main>
        <Footer />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
