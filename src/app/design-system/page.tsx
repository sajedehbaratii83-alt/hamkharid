import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock, Truck, CircleCheck } from "lucide-react";
import { formatToman, toPersianDigits } from "@/lib/persian";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { SelectField, TextField, TextareaField } from "@/components/ui/fields";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = {
  title: "سیستم طراحی",
  robots: { index: false, follow: false },
};

const swatches = [
  { name: "brand-700", hex: "#0A5B42", use: "دکمه اصلی، عنوان‌ها", cls: "bg-brand-700" },
  { name: "brand-900", hex: "#0F493C", use: "بنر و سطوح تیره", cls: "bg-brand-900" },
  { name: "brand-100", hex: "#ECFCEE", use: "سطح مثبت و پیشرفت", cls: "bg-brand-100" },
  { name: "accent-600", hex: "#C2500E", use: "دکمه ثانویه (AA)", cls: "bg-accent-600" },
  { name: "accent-500", hex: "#F67626", use: "فقط تزئینی", cls: "bg-accent-500" },
  { name: "accent-50", hex: "#FBF4EF", use: "سطح انتظار", cls: "bg-accent-50" },
  { name: "cream", hex: "#FEFBF6", use: "پس‌زمینه صفحه", cls: "bg-cream border border-line" },
  { name: "ink", hex: "#1B2B26", use: "متن اصلی", cls: "bg-ink" },
  { name: "muted", hex: "#5E6F68", use: "متن کم‌اهمیت", cls: "bg-muted" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-extrabold text-brand-900">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  // Internal showcase: hidden in production.
  if (process.env.VERCEL_ENV === "production") notFound();

  return (
    <Container className="space-y-12 py-12">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold text-brand-900">سیستم طراحی هم خرید</h1>
        <p className="text-muted">
          صفحه‌ی داخلی برای دیدن توکن‌ها و کامپوننت‌ها. اعداد این صفحه نمونه‌اند و داده‌ی واقعی نیستند.
        </p>
      </header>

      <Section title="رنگ‌ها">
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {swatches.map((s) => (
            <li key={s.name} className="space-y-2">
              <div className={`h-16 rounded-control ${s.cls}`} aria-hidden="true" />
              <p className="text-sm font-bold" dir="ltr">
                {s.name} {s.hex}
              </p>
              <p className="text-sm text-muted">{s.use}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="تایپوگرافی (Vazirmatn)">
        <Card className="space-y-2">
          <p className="text-4xl font-extrabold">تیتر بزرگ ۴۰ پیکسل</p>
          <p className="text-2xl font-extrabold">تیتر بخش ۲۴ پیکسل</p>
          <p className="text-xl font-bold">زیرعنوان ۲۰ پیکسل</p>
          <p className="text-base">متن اصلی ۱۶ پیکسل با ارتفاع خط بلند برای خوانایی متن فارسی.</p>
          <p className="text-sm text-muted">متن کمکی ۱۴ پیکسل</p>
        </Card>
      </Section>

      <Section title="دکمه‌ها">
        <div className="flex flex-wrap items-center gap-3">
          <Button>اصلی</Button>
          <Button variant="accent">ثانویه</Button>
          <Button variant="outline">حاشیه‌دار</Button>
          <Button variant="ghost">ساده</Button>
          <Button loading>در حال ارسال</Button>
          <Button disabled>غیرفعال</Button>
          <Button size="sm">کوچک</Button>
          <Button size="lg">بزرگ</Button>
        </div>
      </Section>

      <Section title="برچسب‌های وضعیت">
        <div className="flex flex-wrap gap-2">
          <Chip tone="success" icon={CircleCheck}>تکمیل شد</Chip>
          <Chip tone="warning" icon={Clock}>{toPersianDigits(12)} ساعت باقی‌مانده</Chip>
          <Chip tone="info">جدید</Chip>
          <Chip tone="danger">لغو شد</Chip>
          <Chip tone="neutral" icon={Truck}>ارسال رایگان</Chip>
        </div>
      </Section>

      <Section title="فرم‌ها">
        <Card className="grid gap-4 md:grid-cols-2">
          <TextField label="عنوان محصول" required placeholder="مثال: کتری برقی استیل" />
          <TextField label="برند" optional placeholder="مثال: فیلیپس" />
          <SelectField
            label="دسته‌بندی"
            required
            placeholder="انتخاب دسته‌بندی"
            options={[
              { value: "digital", label: "کالای دیجیتال" },
              { value: "home", label: "لوازم خانه" },
            ]}
          />
          <TextField
            label="شماره موبایل"
            error="شماره موبایل باید ۱۱ رقم باشد."
            defaultValue="۰۹۱۲"
            inputMode="numeric"
          />
          <div className="md:col-span-2">
            <TextareaField label="توضیحات تکمیلی" optional maxLength={500} placeholder="مثال: رنگ خاص، گارانتی و ..." />
          </div>
        </Card>
      </Section>

      <Section title="پیشرفت و تعداد">
        <Card tone="brand" className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-bold">{toPersianDigits(18)} از {toPersianDigits(30)} نفر</span>
            <Chip tone="warning" icon={Clock}>۴ ساعت باقی‌مانده</Chip>
          </div>
          <ProgressBar value={18} max={30} label="پیشرفت تکمیل خرید گروهی" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <QuantityStepper defaultValue={1} min={1} max={30} />
            <p className="text-lg font-extrabold text-brand-700">{formatToman(1650000)}</p>
          </div>
        </Card>
      </Section>

      <Section title="تب‌ها">
        <Tabs
          label="نمونه تب"
          tabs={[
            { id: "products", label: "محصولات فروشگاه", content: <Card>محتوای تب محصولات</Card> },
            { id: "groups", label: "خریدهای گروهی فعال", content: <Card>محتوای تب خریدهای گروهی</Card> },
          ]}
        />
      </Section>

      <Section title="در حال بارگذاری">
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </Section>
    </Container>
  );
}
