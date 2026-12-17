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
}

const DEMOS: DemoGroupBuy[] = [
  {
    title: "[نمونه] کتری برقی استیل مدل K-220",
    brand: "نمونه‌برند",
    model: "K-220",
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

  const sellers = [
    await ensureDemoSeller(sql, "+989000000003", "فروشنده", "فروشگاه", "demo-store"),
    await ensureDemoSeller(sql, "+989000000004", "فروشنده ۲", "فروشگاه ۲", "demo-store-2"),
    await ensureDemoSeller(sql, "+989000000005", "فروشنده ۳", "فروشگاه ۳", "demo-store-3"),
  ];
  const supporters = await sql<{ id: string }[]>`
    SELECT id FROM users WHERE phone_e164 IN ('+989000000101', '+989000000102', '+989000000103') ORDER BY phone_e164`;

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
    await sql.begin(async (tx) => {
      const [seller] = await tx<{ id: string }[]>`SELECT id FROM seller_profiles WHERE slug = 'demo-store'`;
      if (!seller) throw new Error("Demo seller not found. Run `npm run db:seed:dev` first.");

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
      await tx`DELETE FROM group_purchases WHERE is_demo = true`;
      await tx`DELETE FROM products WHERE is_demo = true`;

      for (const demo of DEMOS) {
        const input = groupBuyInputSchema.parse({
          minTotalQuantity: demo.minTotal,
          maxPerBuyer: demo.maxPerBuyer ?? null,
          startsAt: new Date(now.getTime() + demo.startsInMs),
          endsAt: new Date(now.getTime() + demo.endsInMs),
          shippingFeeToman: demo.shippingFeeToman,
          deliveryDaysMin: 3,
          deliveryDaysMax: 7,
          coverage: "سراسر کشور",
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
            (${seller.id}, ${category.id}, ${demo.title}, ${demo.brand}, ${demo.model ?? null}, ${demo.description},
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
