import type { Metadata } from "next";
import { fa } from "@/messages/fa";
import { PolicyPage } from "@/components/layout/policy-page";

export const metadata: Metadata = { title: fa.footer.rules };

const sections = [
  {
    heading: "پیوستن به خرید گروهی",
    items: [
      "برای پیوستن باید وارد حساب خود شوید.",
      "مبلغ سفارش همان زمان پیوستن پرداخت می‌شود و برای پرداخت ۳۰ دقیقه فرصت دارید.",
      "حد نصاب بر اساس تعداد کالا (عدد) حساب می‌شود.",
    ],
  },
  {
    heading: "قیمت پله‌ای",
    items: [
      "با بیشتر شدن تعداد سفارش‌ها، قیمت می‌تواند به پله‌ی ارزان‌تر برسد.",
      "قیمت نهایی، ارزان‌ترین پله‌ی رسیده در پایان مهلت است و برای همه یکسان اعمال می‌شود.",
      "اگر بیشتر پرداخت کرده باشید، مابه‌التفاوت برگشت داده می‌شود.",
    ],
  },
  {
    heading: "پایان مهلت",
    items: [
      "اگر حد نصاب تکمیل شود، سفارش‌ها برای آماده‌سازی به فروشنده ارسال می‌شوند.",
      "اگر حد نصاب تکمیل نشود، مبلغ پرداخت‌شده کامل برگشت داده می‌شود.",
    ],
  },
];

export default function Page() {
  return <PolicyPage title={fa.footer.rules} sections={sections} />;
}
