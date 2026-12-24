/**
 * Insert clearly-labelled DEMO marketplace data (development only):   npm run db:seed:demo
 *
 * Needs the demo seller from `npm run db:seed:dev`. Everything is marked is_demo = true,
 * titled "[نمونه] ..." and shown with a "نمونه آزمایشی" badge. Public queries hide demo rows
 * in production even if they were inserted by mistake. Re-running replaces the demo rows.
 *
 * The confirmed participants below are FICTIONAL and exist only so progress bars and
 * price tiers can be seen during development.
 */
import postgres from "postgres";
import { groupBuyInputSchema } from "../src/domain/group-buy.schema";
import { buildSearchText } from "../src/marketplace/params";
import type { OfferInput, RequestInput } from "../src/domain/request.schema";
import { createRequest, submitOffer, upsertSupport } from "../src/requests/queries";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

interface DemoGroupBuy {
  title: string;
  brand: string;
  model?: string;
  categorySlug: string;
  description: string;
  specs: { label: string; value: string }[];
  warrantyMonths: number | null;
  minTotal: number;
  maxPerBuyer?: number;
  confirmed: number;
  interested?: number;
  tiers: { minQuantity: number; unitPriceToman: number }[];
  referencePriceToman?: number;
  shippingFeeToman: number;
  startsInMs: number;
  endsInMs: number;
  /** index into DEMO_SELLERS (default 0) */
  seller?: number;
  coverage?: string;
  delivery?: [min: number, max: number];
}

/** Fictional Mashhad stores. Names are clearly demo data (the DB adds the "[نمونه]" prefix). */
const DEMO_SELLERS = [
  { phone: "+989000000003", user: "فروشنده", store: "فروشگاه لوازم خانگی طوس", slug: "demo-store" },
  { phone: "+989000000004", user: "فروشنده ۲", store: "فروشگاه دیجیتال آریا", slug: "demo-store-2" },
  { phone: "+989000000005", user: "فروشنده ۳", store: "فروشگاه ورزش و سفر پاسارگاد", slug: "demo-store-3" },
] as const;

const DEMOS: DemoGroupBuy[] = [
  {
    title: "[نمونه] کتری برقی استیل مدل K-۲۲۰",
    brand: "نمونه‌برند",
    model: "K-۲۲۰",
    categorySlug: "home-kitchen",
    description: "کتری برقی با بدنه‌ی استیل ضدزنگ، مناسب استفاده‌ی روزمره. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "ظرفیت", value: "۱.۸ لیتر" },
      { label: "جنس بدنه", value: "استیل" },
      { label: "توان مصرفی", value: "۱۸۰۰ وات" },
    ],
    warrantyMonths: 12,
    minTotal: 30,
    maxPerBuyer: 5,
    confirmed: 24,
    interested: 5,
    tiers: [
      { minQuantity: 1, unitPriceToman: 1_700_000 },
      { minQuantity: 20, unitPriceToman: 1_650_000 },
      { minQuantity: 40, unitPriceToman: 1_500_000 },
    ],
    referencePriceToman: 2_000_000,
    shippingFeeToman: 80_000,
    startsInMs: -5 * DAY,
    endsInMs: 5 * DAY,
  },
  {
    title: "[نمونه] هدفون بی‌سیم مدل QX",
    brand: "نمونه‌برند",
    categorySlug: "audio-video",
    description: "هدفون بی‌سیم با باتری ۳۰ ساعته. (داده‌ی نمونه برای توسعه)",
    specs: [{ label: "اتصال", value: "بلوتوث ۵" }],
    warrantyMonths: 18,
    minTotal: 15,
    confirmed: 8,
    tiers: [
      { minQuantity: 1, unitPriceToman: 2_100_000 },
      { minQuantity: 15, unitPriceToman: 1_990_000 },
    ],
    shippingFeeToman: 0,
    startsInMs: -3 * DAY,
    endsInMs: 2 * DAY,
  },
  {
    title: "[نمونه] سرخ‌کن بدون روغن ۶ لیتری",
    brand: "نمونه‌برند",
    categorySlug: "home-appliances",
    description: "سرخ‌کن بدون روغن با صفحه‌نمایش دیجیتال. (داده‌ی نمونه برای توسعه)",
    specs: [{ label: "ظرفیت", value: "۶ لیتر" }],
    warrantyMonths: 12,
    minTotal: 30,
    confirmed: 12,
    tiers: [
      { minQuantity: 1, unitPriceToman: 3_000_000 },
      { minQuantity: 30, unitPriceToman: 2_890_000 },
    ],
    referencePriceToman: 3_900_000,
    shippingFeeToman: 50_000,
    startsInMs: -1 * DAY,
    endsInMs: 6 * DAY,
  },
  {
    title: "[نمونه] کوله‌پشتی حرفه‌ای لپ‌تاپ",
    brand: "نمونه‌برند",
    categorySlug: "fashion",
    description: "کوله‌پشتی ضدآب با جیب مخصوص لپ‌تاپ. (داده‌ی نمونه برای توسعه)",
    specs: [],
    warrantyMonths: null,
    minTotal: 20,
    confirmed: 20,
    tiers: [
      { minQuantity: 1, unitPriceToman: 1_790_000 },
      { minQuantity: 40, unitPriceToman: 1_690_000 },
    ],
    shippingFeeToman: 0,
    startsInMs: -6 * DAY,
    endsInMs: 3 * DAY,
  },
  {
    title: "[نمونه] کفش ورزشی دویدن",
    brand: "نمونه‌برند",
    categorySlug: "sports-travel",
    description: "کفش ورزشی سبک مناسب دویدن. (داده‌ی نمونه برای توسعه)",
    specs: [],
    warrantyMonths: null,
    minTotal: 20,
    confirmed: 5,
    tiers: [{ minQuantity: 1, unitPriceToman: 2_490_000 }],
    shippingFeeToman: 0,
    startsInMs: -2 * DAY,
    endsInMs: 12 * HOUR,
  },
  {
    title: "[نمونه] جاروبرقی سطلی (به‌زودی)",
    brand: "نمونه‌برند",
    categorySlug: "home-appliances",
    description: "این نمونه هنوز شروع نشده است. (داده‌ی نمونه برای توسعه)",
    specs: [],
    warrantyMonths: 24,
    minTotal: 15,
    confirmed: 0,
    tiers: [{ minQuantity: 1, unitPriceToman: 4_500_000 }],
    shippingFeeToman: 100_000,
    startsInMs: 2 * DAY,
    endsInMs: 9 * DAY,
  },
  {
    title: "[نمونه] ماگ حرارتی (مهلت‌گذشته، به حداقل نرسید)",
    brand: "نمونه‌برند",
    categorySlug: "home-kitchen",
    description: "نمونه‌ای برای دیدن وضعیت «به حداقل نرسید». (داده‌ی نمونه برای توسعه)",
    specs: [],
    warrantyMonths: null,
    minTotal: 30,
    confirmed: 4,
    tiers: [{ minQuantity: 1, unitPriceToman: 450_000 }],
    shippingFeeToman: 30_000,
    startsInMs: -10 * DAY,
    endsInMs: -1 * DAY,
  },
  {
    title: "[نمونه] گوشی هوشمند ۱۲۸ گیگابایت مدل A۱۵",
    brand: "آرمان",
    model: "A۱۵",
    categorySlug: "digital",
    description: "گوشی با نمایشگر ۶٫۵ اینچ، دوربین ۵۰ مگاپیکسل و باتری ۵۰۰۰ میلی‌آمپر. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "حافظه", value: "۱۲۸ گیگابایت" },
      { label: "رم", value: "۶ گیگابایت" },
      { label: "باتری", value: "۵۰۰۰ میلی‌آمپر" },
    ],
    warrantyMonths: 18,
    minTotal: 20,
    maxPerBuyer: 3,
    confirmed: 13,
    interested: 4,
    tiers: [
      { minQuantity: 1, unitPriceToman: 14_900_000 },
      { minQuantity: 20, unitPriceToman: 14_300_000 },
      { minQuantity: 50, unitPriceToman: 13_700_000 },
    ],
    referencePriceToman: 15_900_000,
    shippingFeeToman: 0,
    startsInMs: -4 * DAY,
    endsInMs: 6 * DAY,
    seller: 1,
    delivery: [1, 3],
  },
  {
    title: "[نمونه] پاوربانک ۲۰۰۰۰ میلی‌آمپر شارژ سریع",
    brand: "نوین",
    categorySlug: "digital",
    description: "پاوربانک دو‌پورت با شارژ سریع ۲۲٫۵ وات و نمایشگر دیجیتال. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "ظرفیت", value: "۲۰۰۰۰ میلی‌آمپر" },
      { label: "خروجی", value: "۲۲٫۵ وات" },
    ],
    warrantyMonths: 12,
    minTotal: 30,
    maxPerBuyer: 5,
    confirmed: 22,
    tiers: [
      { minQuantity: 1, unitPriceToman: 890_000 },
      { minQuantity: 30, unitPriceToman: 830_000 },
      { minQuantity: 80, unitPriceToman: 760_000 },
    ],
    referencePriceToman: 990_000,
    shippingFeeToman: 40_000,
    startsInMs: -6 * DAY,
    endsInMs: 4 * DAY,
    seller: 1,
    delivery: [1, 2],
  },
  {
    title: "[نمونه] ساعت هوشمند مدل S۵",
    brand: "آرمان",
    model: "S۵",
    categorySlug: "digital",
    description: "ساعت هوشمند ضدآب با پایش ضربان و خواب و باتری ۷ روزه. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "صفحه", value: "۱٫۸ اینچ AMOLED" },
      { label: "ضدآب", value: "IP۶۸" },
    ],
    warrantyMonths: 12,
    minTotal: 25,
    confirmed: 9,
    tiers: [
      { minQuantity: 1, unitPriceToman: 2_400_000 },
      { minQuantity: 25, unitPriceToman: 2_250_000 },
      { minQuantity: 60, unitPriceToman: 2_100_000 },
    ],
    referencePriceToman: 2_700_000,
    shippingFeeToman: 0,
    startsInMs: -2 * DAY,
    endsInMs: 9 * DAY,
    seller: 1,
    delivery: [1, 3],
  },
  {
    title: "[نمونه] ست قابلمه‌ی گرانیتی ۸ پارچه",
    brand: "پارس‌ساز",
    categorySlug: "home-kitchen",
    description: "ست کامل قابلمه با پوشش گرانیت ضدچسب، مناسب همه‌ی انواع اجاق. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "تعداد", value: "۸ پارچه" },
      { label: "پوشش", value: "گرانیت" },
    ],
    warrantyMonths: 24,
    minTotal: 20,
    maxPerBuyer: 2,
    confirmed: 17,
    tiers: [
      { minQuantity: 1, unitPriceToman: 3_200_000 },
      { minQuantity: 20, unitPriceToman: 2_950_000 },
      { minQuantity: 50, unitPriceToman: 2_700_000 },
    ],
    referencePriceToman: 3_600_000,
    shippingFeeToman: 90_000,
    startsInMs: -7 * DAY,
    endsInMs: 3 * DAY,
    seller: 0,
    delivery: [1, 3],
  },
  {
    title: "[نمونه] مخلوط‌کن ۱۰۰۰ وات تیغه‌ی استیل",
    brand: "پارس‌ساز",
    categorySlug: "home-kitchen",
    description: "مخلوط‌کن با پارچ شیشه‌ای ۱٫۵ لیتری و سه سرعت. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "توان", value: "۱۰۰۰ وات" },
      { label: "ظرفیت", value: "۱٫۵ لیتر" },
    ],
    warrantyMonths: 18,
    minTotal: 15,
    confirmed: 15,
    tiers: [
      { minQuantity: 1, unitPriceToman: 2_350_000 },
      { minQuantity: 15, unitPriceToman: 2_200_000 },
      { minQuantity: 40, unitPriceToman: 2_050_000 },
    ],
    referencePriceToman: 2_600_000,
    shippingFeeToman: 60_000,
    startsInMs: -8 * DAY,
    endsInMs: 2 * DAY,
    seller: 0,
    delivery: [1, 2],
  },
  {
    title: "[نمونه] جاروبرقی ۲۲۰۰ وات با کیسه",
    brand: "پارس‌ساز",
    categorySlug: "home-appliances",
    description: "جاروبرقی قدرتمند با فیلتر هپا و کابل جمع‌شونده. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "توان", value: "۲۲۰۰ وات" },
      { label: "فیلتر", value: "هپا" },
    ],
    warrantyMonths: 24,
    minTotal: 20,
    confirmed: 12,
    tiers: [
      { minQuantity: 1, unitPriceToman: 7_400_000 },
      { minQuantity: 10, unitPriceToman: 6_900_000 },
      { minQuantity: 25, unitPriceToman: 6_500_000 },
    ],
    referencePriceToman: 7_900_000,
    shippingFeeToman: 150_000,
    startsInMs: -3 * DAY,
    endsInMs: 7 * DAY,
    seller: 0,
    delivery: [2, 4],
  },
  {
    title: "[نمونه] مایکروویو دیجیتال ۲۵ لیتری",
    brand: "نوین",
    categorySlug: "home-appliances",
    description: "مایکروویو با پنل لمسی، گرمکن و ۱۰ برنامه‌ی پخت. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "ظرفیت", value: "۲۵ لیتر" },
      { label: "توان", value: "۹۰۰ وات" },
    ],
    warrantyMonths: 18,
    minTotal: 15,
    confirmed: 6,
    tiers: [
      { minQuantity: 1, unitPriceToman: 6_800_000 },
      { minQuantity: 15, unitPriceToman: 6_450_000 },
      { minQuantity: 35, unitPriceToman: 6_200_000 },
    ],
    referencePriceToman: 7_300_000,
    shippingFeeToman: 120_000,
    startsInMs: -1 * DAY,
    endsInMs: 10 * DAY,
    seller: 0,
    delivery: [2, 4],
  },
  {
    title: "[نمونه] کت‌وشلوار مردانه‌ی فاستونی",
    brand: "آریانا",
    categorySlug: "fashion",
    description: "کت‌وشلوار دوخت ایران با پارچه‌ی فاستونی؛ سایزهای ۴۶ تا ۵۸. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "جنس", value: "فاستونی" },
      { label: "سایز", value: "۴۶ تا ۵۸" },
    ],
    warrantyMonths: 0,
    minTotal: 20,
    maxPerBuyer: 2,
    confirmed: 6,
    tiers: [
      { minQuantity: 1, unitPriceToman: 4_900_000 },
      { minQuantity: 20, unitPriceToman: 4_500_000 },
      { minQuantity: 50, unitPriceToman: 4_100_000 },
    ],
    referencePriceToman: 5_400_000,
    shippingFeeToman: 0,
    startsInMs: -2 * DAY,
    endsInMs: 8 * DAY,
    seller: 1,
    delivery: [2, 5],
  },
  {
    title: "[نمونه] سشوار حرفه‌ای ۲۲۰۰ وات یونیزه",
    brand: "نوین",
    categorySlug: "beauty-health",
    description: "سشوار با موتور AC و ۳ سرعت و نازل مخصوص حالت‌دهی. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "توان", value: "۲۲۰۰ وات" },
      { label: "قابلیت", value: "یونیزه" },
    ],
    warrantyMonths: 12,
    minTotal: 20,
    confirmed: 14,
    tiers: [
      { minQuantity: 1, unitPriceToman: 1_850_000 },
      { minQuantity: 20, unitPriceToman: 1_700_000 },
      { minQuantity: 45, unitPriceToman: 1_580_000 },
    ],
    referencePriceToman: 2_050_000,
    shippingFeeToman: 40_000,
    startsInMs: -5 * DAY,
    endsInMs: 5 * DAY,
    seller: 1,
    delivery: [1, 2],
  },
  {
    title: "[نمونه] فشارسنج دیجیتال بازویی",
    brand: "سلامت‌یار",
    categorySlug: "beauty-health",
    description: "فشارسنج بازویی با حافظه‌ی ۹۰ نتیجه و تشخیص ضربان نامنظم. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "نوع", value: "بازویی" },
      { label: "حافظه", value: "۹۰ نتیجه" },
    ],
    warrantyMonths: 24,
    minTotal: 25,
    confirmed: 8,
    tiers: [
      { minQuantity: 1, unitPriceToman: 1_450_000 },
      { minQuantity: 25, unitPriceToman: 1_300_000 },
      { minQuantity: 60, unitPriceToman: 1_200_000 },
    ],
    referencePriceToman: 1_600_000,
    shippingFeeToman: 0,
    startsInMs: -3 * DAY,
    endsInMs: 9 * DAY,
    seller: 1,
    delivery: [1, 3],
  },
  {
    title: "[نمونه] چادر کوهنوردی ۴ نفره‌ی ضدآب",
    brand: "کوهیار",
    categorySlug: "sports-travel",
    description: "چادر سه‌فصل دولایه با اسکلت فایبرگلاس و کیف حمل. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "ظرفیت", value: "۴ نفر" },
      { label: "ستون آب", value: "۳۰۰۰ میلی‌متر" },
    ],
    warrantyMonths: 6,
    minTotal: 12,
    maxPerBuyer: 2,
    confirmed: 11,
    tiers: [
      { minQuantity: 1, unitPriceToman: 4_600_000 },
      { minQuantity: 12, unitPriceToman: 4_250_000 },
      { minQuantity: 30, unitPriceToman: 3_900_000 },
    ],
    referencePriceToman: 5_000_000,
    shippingFeeToman: 150_000,
    startsInMs: -9 * DAY,
    endsInMs: 2 * DAY,
    seller: 2,
    delivery: [2, 4],
  },
  {
    title: "[نمونه] دوچرخه‌ی کوهستان ۲۷٫۵ اینچ ۲۱ سرعته",
    brand: "کوهیار",
    categorySlug: "sports-travel",
    description: "دوچرخه با فریم آلومینیومی، ترمز دیسکی و دنده‌ی شیمانو. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "فریم", value: "آلومینیوم" },
      { label: "ترمز", value: "دیسکی" },
    ],
    warrantyMonths: 12,
    minTotal: 10,
    confirmed: 4,
    tiers: [
      { minQuantity: 1, unitPriceToman: 9_800_000 },
      { minQuantity: 10, unitPriceToman: 9_300_000 },
      { minQuantity: 25, unitPriceToman: 8_800_000 },
    ],
    referencePriceToman: 10_500_000,
    shippingFeeToman: 300_000,
    startsInMs: -1 * DAY,
    endsInMs: 12 * DAY,
    seller: 2,
    delivery: [2, 5],
  },
  {
    title: "[نمونه] اسپیکر بلوتوثی ضدآب ۲۰ وات",
    brand: "آوا",
    categorySlug: "audio-video",
    description: "اسپیکر قابل‌حمل با باتری ۱۲ ساعته و اتصال دو‌به‌دو. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "توان", value: "۲۰ وات" },
      { label: "ضدآب", value: "IPX۷" },
    ],
    warrantyMonths: 12,
    minTotal: 20,
    confirmed: 16,
    tiers: [
      { minQuantity: 1, unitPriceToman: 2_100_000 },
      { minQuantity: 20, unitPriceToman: 1_950_000 },
      { minQuantity: 50, unitPriceToman: 1_800_000 },
    ],
    referencePriceToman: 2_300_000,
    shippingFeeToman: 0,
    startsInMs: -5 * DAY,
    endsInMs: 4 * DAY,
    seller: 1,
    delivery: [1, 2],
  },
  {
    title: "[نمونه] تلویزیون ۵۵ اینچ ۴K هوشمند",
    brand: "آوا",
    categorySlug: "audio-video",
    description: "تلویزیون اسمارت با پنل ۴K، HDR و سیستم‌عامل اندروید. (داده‌ی نمونه برای توسعه)",
    specs: [
      { label: "اندازه", value: "۵۵ اینچ" },
      { label: "وضوح", value: "۴K" },
    ],
    warrantyMonths: 24,
    minTotal: 10,
    maxPerBuyer: 2,
    confirmed: 7,
    tiers: [
      { minQuantity: 1, unitPriceToman: 22_500_000 },
      { minQuantity: 10, unitPriceToman: 21_300_000 },
      { minQuantity: 25, unitPriceToman: 20_400_000 },
    ],
    referencePriceToman: 24_000_000,
    shippingFeeToman: 400_000,
    startsInMs: -2 * DAY,
    endsInMs: 11 * DAY,
    seller: 1,
    delivery: [2, 4],
  },
];

async function ensureDemoSeller(
  sql: postgres.Sql,
  phone: string,
  userName: string,
  storeName: string,
  slug: string,
): Promise<{ userId: string; sellerId: string }> {
  const [user] = await sql<{ id: string }[]>`
    INSERT INTO users (phone_e164, display_name, phone_verified_at) VALUES (${phone}, ${`[نمونه] ${userName}`}, now())
    ON CONFLICT (phone_e164) DO UPDATE SET display_name = EXCLUDED.display_name RETURNING id`;
  if (!user) throw new Error("demo seller user failed");
  await sql`INSERT INTO user_roles (user_id, role) VALUES (${user.id}, 'buyer') ON CONFLICT DO NOTHING`;
  await sql`INSERT INTO user_roles (user_id, role) VALUES (${user.id}, 'seller') ON CONFLICT DO NOTHING`;
  const [seller] = await sql<{ id: string }[]>`
    INSERT INTO seller_profiles (user_id, store_name, slug, verification_status, city)
    VALUES (${user.id}, ${`[نمونه] ${storeName}`}, ${slug}, 'verified', 'مشهد')
    ON CONFLICT (user_id) DO UPDATE SET store_name = EXCLUDED.store_name RETURNING id`;
  if (!seller) throw new Error("demo seller profile failed");
  return { userId: user.id, sellerId: seller.id };
}

/**
 * Re-running the demo seed replaces the demo listings/requests. If you tried a (fake-money) order on one of them,
 * that order points at the row we are about to delete, so remove those DEMO orders first (children before parents).
 */
async function deleteDemoOrders(sql: postgres.Sql | postgres.TransactionSql) {
  // Plain SQL (no embedded fragments): the same sub-select is written out for each table.
  await sql`
    DELETE FROM refunds WHERE order_id IN (
      SELECT o.id FROM orders o
      LEFT JOIN group_purchases g ON g.id = o.group_purchase_id
      LEFT JOIN buyer_requests r ON r.id = o.request_id
      WHERE g.is_demo = true OR r.is_demo = true)`;
  await sql`
    DELETE FROM payments WHERE order_id IN (
      SELECT o.id FROM orders o
      LEFT JOIN group_purchases g ON g.id = o.group_purchase_id
      LEFT JOIN buyer_requests r ON r.id = o.request_id
      WHERE g.is_demo = true OR r.is_demo = true)`;
  await sql`
    DELETE FROM orders WHERE id IN (
      SELECT o.id FROM orders o
      LEFT JOIN group_purchases g ON g.id = o.group_purchase_id
      LEFT JOIN buyer_requests r ON r.id = o.request_id
      WHERE g.is_demo = true OR r.is_demo = true)`;
}

function demoRequest(patch: Partial<RequestInput> & Pick<RequestInput, "title" | "categorySlug" | "quantity">): RequestInput {
  return {
    brand: null,
    model: null,
    referenceUrl: null,
    description: "این یک درخواست نمونه برای توسعه است.",
    notes: "",
    unit: "piece",
    flexibleQuantity: false,
    targetUnitPriceToman: null,
    maxUnitPriceToman: null,
    priceNegotiable: false,
    deliveryCity: "مشهد",
    deliveryMethod: "shipping",
    neededWithinDays: 10,
    urgency: "normal",
    expiresInDays: 14,
    ...patch,
  };
}

async function seedDemoRequests(sql: postgres.Sql) {
  const now = new Date();
  const [buyer] = await sql<{ id: string }[]>`SELECT id FROM users WHERE phone_e164 = '+989000000002'`;
  if (!buyer) throw new Error("Demo buyer not found. Run `npm run db:seed:dev` first.");

  const sellers = [];
  for (const d of DEMO_SELLERS) sellers.push(await ensureDemoSeller(sql, d.phone, d.user, d.store, d.slug));
  const supporters = await sql<{ id: string }[]>`
    SELECT id FROM users WHERE phone_e164 IN ('+989000000101', '+989000000102', '+989000000103') ORDER BY phone_e164`;

  await deleteDemoOrders(sql);
  await sql`DELETE FROM buyer_requests WHERE is_demo = true`;

  const make = async (data: RequestInput) => {
    const result = await createRequest(sql, { userId: buyer.id, data, now, maxOpen: 1000, isDemo: true });
    if (!result.ok) throw new Error(`demo request failed: ${result.code}`);
    return result.id;
  };
  const offer = async (requestId: string, seller: { userId: string; sellerId: string }, data: OfferInput) => {
    const result = await submitOffer(sql, { requestId, sellerProfileId: seller.sellerId, sellerUserId: seller.userId, data, now });
    if (!result.ok) throw new Error(`demo offer failed: ${result.code}`);
  };

  // 1) Receiving offers, aggregated demand 24 (10 + 5 + 5 + 4), three competing offers.
  const kettle = await make(
    demoRequest({
      title: "[نمونه] کتری برقی استیل",
      categorySlug: "home-kitchen",
      quantity: 10,
      flexibleQuantity: true,
      targetUnitPriceToman: 1_500_000,
      maxUnitPriceToman: 1_700_000,
      priceNegotiable: true,
      expiresInDays: 14,
    }),
  );
  for (const [i, quantity] of [5, 5, 4].entries()) {
    const user = supporters[i];
    if (user) await upsertSupport(sql, { requestId: kettle, userId: user.id, quantity, now });
  }
  await offer(kettle, sellers[0]!, {
    minQuantity: 10,
    availableQuantity: 30,
    tiers: [
      { minQuantity: 10, unitPriceToman: 1_500_000 },
      { minQuantity: 20, unitPriceToman: 1_450_000 },
    ],
    shippingFeeToman: 120_000,
    deliveryDays: 5,
    warrantyMonths: 12,
    validityDays: 5,
    terms: "نمونه: پرداخت در محل تحویل.",
  });
  await offer(kettle, sellers[1]!, {
    minQuantity: 10,
    availableQuantity: 50,
    tiers: [
      { minQuantity: 10, unitPriceToman: 1_480_000 },
      { minQuantity: 20, unitPriceToman: 1_380_000 },
      { minQuantity: 40, unitPriceToman: 1_300_000 },
    ],
    shippingFeeToman: 500_000,
    deliveryDays: 7,
    warrantyMonths: 6,
    validityDays: 7,
    terms: "",
  });
  await offer(kettle, sellers[2]!, {
    minQuantity: 30,
    availableQuantity: 60,
    tiers: [{ minQuantity: 30, unitPriceToman: 1_320_000 }],
    shippingFeeToman: 0,
    deliveryDays: 3,
    warrantyMonths: 12,
    validityDays: 3,
    terms: "نمونه: حداقل سفارش ۳۰ عدد؛ این پیشنهاد با تقاضای فعلی فعال نمی‌شود.",
  });

  // 2) Waiting for offers.
  await make(
    demoRequest({
      title: "[نمونه] هدفون بی‌سیم",
      categorySlug: "audio-video",
      quantity: 15,
      targetUnitPriceToman: 2_000_000,
      expiresInDays: 7,
      deliveryCity: "تهران",
    }),
  );

  // 3) Urgent, one offer.
  const fryer = await make(
    demoRequest({
      title: "[نمونه] سرخ‌کن بدون روغن",
      categorySlug: "home-appliances",
      quantity: 12,
      targetUnitPriceToman: 3_000_000,
      urgency: "urgent",
      neededWithinDays: 7,
      expiresInDays: 7,
    }),
  );
  await offer(fryer, sellers[0]!, {
    minQuantity: 5,
    availableQuantity: 40,
    tiers: [{ minQuantity: 5, unitPriceToman: 2_890_000 }],
    shippingFeeToman: 50_000,
    deliveryDays: 4,
    warrantyMonths: 12,
    validityDays: 3,
    terms: "",
  });

  // 4) More realistic requests, all delivered in Mashhad, with different states and offers.
  const more: { data: Parameters<typeof demoRequest>[0]; offers: { seller: 0 | 1 | 2; data: OfferInput }[] }[] = [
    {
      data: { title: "[نمونه] لپ‌تاپ ۱۵ اینچ رم ۱۶ گیگ", categorySlug: "digital", quantity: 8, flexibleQuantity: true, targetUnitPriceToman: 32_000_000, maxUnitPriceToman: 36_000_000, priceNegotiable: true, expiresInDays: 12, description: "برای دانشجوها و کارمندان یک مجموعه؛ پردازنده‌ی نسل جدید و SSD ۵۱۲ گیگابایت." },
      offers: [
        { seller: 1, data: { minQuantity: 5, availableQuantity: 20, tiers: [{ minQuantity: 5, unitPriceToman: 34_500_000 }, { minQuantity: 10, unitPriceToman: 33_200_000 }], shippingFeeToman: 0, deliveryDays: 3, warrantyMonths: 18, validityDays: 6, terms: "نمونه: گارانتی معتبر و فاکتور رسمی." } },
        { seller: 0, data: { minQuantity: 4, availableQuantity: 10, tiers: [{ minQuantity: 4, unitPriceToman: 35_100_000 }], shippingFeeToman: 150_000, deliveryDays: 5, warrantyMonths: 12, validityDays: 5, terms: "" } },
      ],
    },
    {
      data: { title: "[نمونه] یخچال فریزر ساید بای ساید", categorySlug: "home-appliances", quantity: 3, targetUnitPriceToman: 85_000_000, expiresInDays: 10, description: "ظرفیت حدود ۶۰۰ لیتر، استاندارد انرژی A+." },
      offers: [{ seller: 0, data: { minQuantity: 2, availableQuantity: 6, tiers: [{ minQuantity: 2, unitPriceToman: 88_000_000 }], shippingFeeToman: 500_000, deliveryDays: 6, warrantyMonths: 24, validityDays: 7, terms: "نمونه: نصب و تحویل درب منزل در مشهد." } }],
    },
    {
      data: { title: "[نمونه] کفش و پوشاک زمستانی بچگانه", categorySlug: "fashion", quantity: 20, flexibleQuantity: true, targetUnitPriceToman: 1_200_000, expiresInDays: 9, description: "برای یک مهدکودک؛ سایزهای ۲۸ تا ۳۴." },
      offers: [],
    },
    {
      data: { title: "[نمونه] تردمیل خانگی تاشو", categorySlug: "sports-travel", quantity: 5, targetUnitPriceToman: 18_000_000, maxUnitPriceToman: 21_000_000, priceNegotiable: true, expiresInDays: 15 },
      offers: [
        { seller: 2, data: { minQuantity: 3, availableQuantity: 8, tiers: [{ minQuantity: 3, unitPriceToman: 19_500_000 }, { minQuantity: 6, unitPriceToman: 18_400_000 }], shippingFeeToman: 300_000, deliveryDays: 4, warrantyMonths: 18, validityDays: 7, terms: "نمونه: نصب رایگان." } },
      ],
    },
    {
      data: { title: "[نمونه] تبلت ۱۰ اینچ برای کلاس آموزشی", categorySlug: "digital", quantity: 15, targetUnitPriceToman: 9_000_000, urgency: "urgent", neededWithinDays: 7, expiresInDays: 6 },
      offers: [
        { seller: 1, data: { minQuantity: 10, availableQuantity: 30, tiers: [{ minQuantity: 10, unitPriceToman: 9_400_000 }, { minQuantity: 20, unitPriceToman: 9_050_000 }], shippingFeeToman: 0, deliveryDays: 2, warrantyMonths: 12, validityDays: 4, terms: "" } },
        { seller: 0, data: { minQuantity: 5, availableQuantity: 12, tiers: [{ minQuantity: 5, unitPriceToman: 9_650_000 }], shippingFeeToman: 100_000, deliveryDays: 3, warrantyMonths: 12, validityDays: 4, terms: "" } },
      ],
    },
    {
      data: { title: "[نمونه] ست مبلمان راحتی ۷ نفره", categorySlug: "home-kitchen", quantity: 2, targetUnitPriceToman: 40_000_000, expiresInDays: 20 },
      offers: [],
    },
  ];
  for (const item of more) {
    const id = await make(demoRequest(item.data));
    for (const o of item.offers) await offer(id, sellers[o.seller]!, o.data);
  }
}

/** Split `total` into at most `maxBuyers` positive parts. */
function split(total: number, maxBuyers: number): number[] {
  if (total <= 0) return [];
  const buyers = Math.min(total, maxBuyers);
  const base = Math.floor(total / buyers);
  const extra = total % buyers;
  return Array.from({ length: buyers }, (_, i) => base + (i < extra ? 1 : 0));
}

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // ignore
  }

  if (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "production") {
    console.error("Refusing to seed demo data in a production-like environment.");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. See docs/SETUP.md.");
    process.exit(1);
  }
  const host = new URL(url).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!isLocal && !process.argv.includes("--allow-remote")) {
    console.error(`"${host}" is not a local database. Re-run with --allow-remote ONLY if this is a throw-away dev database.`);
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const now = new Date();
    const demoSellers: Awaited<ReturnType<typeof ensureDemoSeller>>[] = [];
    for (const d of DEMO_SELLERS) demoSellers.push(await ensureDemoSeller(sql, d.phone, d.user, d.store, d.slug));
    await sql.begin(async (tx) => {

      // Fictional demo buyers (confirmed participants).
      const buyerIds: string[] = [];
      for (let i = 1; i <= 12; i++) {
        const phone = `+9890000001${String(i).padStart(2, "0")}`;
        const [row] = await tx<{ id: string }[]>`
          INSERT INTO users (phone_e164, display_name, phone_verified_at)
          VALUES (${phone}, ${`[نمونه] خریدار ${i}`}, ${now})
          ON CONFLICT (phone_e164) DO UPDATE SET display_name = EXCLUDED.display_name
          RETURNING id`;
        if (!row) throw new Error("buyer seed failed");
        await tx`INSERT INTO user_roles (user_id, role) VALUES (${row.id}, 'buyer') ON CONFLICT DO NOTHING`;
        buyerIds.push(row.id);
      }

      // Replace previous demo rows (participants/tiers/media cascade).
      await deleteDemoOrders(tx);
      await tx`DELETE FROM group_purchases WHERE is_demo = true`;
      await tx`DELETE FROM products WHERE is_demo = true`;

      for (const demo of DEMOS) {
        const seller = demoSellers[demo.seller ?? 0];
        if (!seller) throw new Error("demo seller missing");
        const input = groupBuyInputSchema.parse({
          minTotalQuantity: demo.minTotal,
          maxPerBuyer: demo.maxPerBuyer ?? null,
          startsAt: new Date(now.getTime() + demo.startsInMs),
          endsAt: new Date(now.getTime() + demo.endsInMs),
          shippingFeeToman: demo.shippingFeeToman,
          deliveryDaysMin: demo.delivery?.[0] ?? 1,
          deliveryDaysMax: demo.delivery?.[1] ?? 3,
          coverage: demo.coverage ?? "مشهد و حومه",
          referencePriceToman: demo.referencePriceToman ?? null,
          tiers: demo.tiers,
        });

        const [category] = await tx<{ id: string; name_fa: string }[]>`
          SELECT id, name_fa FROM categories WHERE slug = ${demo.categorySlug}`;
        if (!category) throw new Error(`Category not found: ${demo.categorySlug} (run npm run db:migrate)`);

        const [product] = await tx<{ id: string }[]>`
          INSERT INTO products
            (seller_profile_id, category_id, title, brand, model, description, specs, warranty_months, search_text, is_demo, status)
          VALUES
            (${seller.sellerId}, ${category.id}, ${demo.title}, ${demo.brand}, ${demo.model ?? null}, ${demo.description},
             ${tx.json(demo.specs as postgres.JSONValue)}, ${demo.warrantyMonths},
             ${buildSearchText([demo.title, demo.brand, demo.model, category.name_fa])}, true, 'active')
          RETURNING id`;
        if (!product) throw new Error("product insert failed");

        const [gb] = await tx<{ id: string }[]>`
          INSERT INTO group_purchases
            (product_id, status, min_total_quantity, max_total_quantity, min_per_buyer, max_per_buyer, starts_at, ends_at,
             shipping_fee_toman, delivery_days_min, delivery_days_max, coverage, reference_price_toman, is_demo)
          VALUES
            (${product.id}, 'active', ${input.minTotalQuantity}, ${input.maxTotalQuantity}, ${input.minPerBuyer},
             ${input.maxPerBuyer}, ${input.startsAt}, ${input.endsAt}, ${input.shippingFeeToman},
             ${input.deliveryDaysMin}, ${input.deliveryDaysMax}, ${input.coverage}, ${input.referencePriceToman}, true)
          RETURNING id`;
        if (!gb) throw new Error("group purchase insert failed");

        for (const tier of input.tiers) {
          await tx`
            INSERT INTO group_price_tiers (group_purchase_id, min_quantity, unit_price_toman)
            VALUES (${gb.id}, ${tier.minQuantity}, ${tier.unitPriceToman})`;
        }

        const confirmedParts = split(demo.confirmed, 8);
        for (const [i, quantity] of confirmedParts.entries()) {
          const userId = buyerIds[i];
          if (!userId) continue;
          await tx`
            INSERT INTO group_participants (group_purchase_id, user_id, quantity, status, confirmed_at)
            VALUES (${gb.id}, ${userId}, ${quantity}, 'confirmed', ${now})`;
        }
        const interestedParts = split(demo.interested ?? 0, 2);
        for (const [i, quantity] of interestedParts.entries()) {
          const userId = buyerIds[8 + i];
          if (!userId) continue;
          await tx`
            INSERT INTO group_participants (group_purchase_id, user_id, quantity, status)
            VALUES (${gb.id}, ${userId}, ${quantity}, 'interested')`;
        }
      }
    });

    // ------------------------------------------------------------------ demo requests + offers
    await seedDemoRequests(sql);
    console.log(`Demo marketplace data ready: ${DEMOS.length} group purchases (all marked is_demo).`);
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error("Demo seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
