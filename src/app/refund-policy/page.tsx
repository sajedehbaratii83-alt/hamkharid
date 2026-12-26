import type { Metadata } from "next";
import { fa } from "@/messages/fa";
import { PolicyPage } from "@/components/layout/policy-page";

export const metadata: Metadata = { title: fa.footer.refundPolicy };

const sections = [
  {
    heading: "لغو توسط خریدار",
    items: [
      "تا زمانی که خرید گروهی باز است، می‌توانید انصراف دهید و کل مبلغ را پس بگیرید.",
      "سفارش پرداخت‌شده تا پیش از ارسال قابل لغو است.",
      "سفارش پرداخت‌نشده بدون هیچ هزینه‌ای لغو می‌شود.",
    ],
  },
  {
    heading: "بازپرداخت",
    items: [
      "اگر خرید گروهی به حد نصاب نرسد، کل مبلغ برگشت داده می‌شود.",
      "اگر پرداخت تکراری یا دیرهنگام باشد، کامل برگشت داده می‌شود.",
      "وضعیت سفارش را در بخش «سفارش‌های من» ببینید.",
    ],
  },
];

export default function Page() {
  return <PolicyPage title={fa.footer.refundPolicy} sections={sections} />;
}
