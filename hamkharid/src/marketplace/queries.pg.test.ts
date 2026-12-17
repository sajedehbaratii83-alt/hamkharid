import path from "node:path";
import { describe, expect, it } from "vitest";
import type postgres from "postgres";
import {
  getGroupBuyDetail,
  getInterestContext,
  getParticipation,
  getStore,
  listCategories,
  listGroupBuys,
  settleExpiredGroupBuys,
  upsertInterest,
  withdrawInterest,
  type ListFilters,
} from "./queries";
import { buildSearchText, searchPatterns } from "./params";

/**
 * Runs the marketplace SQL against a REAL PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hamkharid_test npm test
 * Use a throw-away database: migrations are applied and test rows are inserted.
 * Every test uses its own random search token, so tests do not see each other's rows.
 */
const url = process.env.TEST_DATABASE_URL;
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

type Sql = postgres.Sql;
const rand = () => Math.random().toString(36).slice(2, 10);

async function getSql(): Promise<Sql> {
  const postgresModule = (await import("postgres")).default;
  const { runMigrations } = await import("../db/migrate");
  const sql = postgresModule(url as string, { max: 5, onnotice: () => {} });
  await runMigrations(sql, path.join(process.cwd(), "src", "db", "migrations"));
  return sql;
}

async function createUser(sql: Sql): Promise<string> {
  let digits = "";
  for (let i = 0; i < 9; i++) digits += Math.floor(Math.random() * 10);
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO users (phone_e164, phone_verified_at) VALUES (${`+989${digits}`}, now()) RETURNING id`;
  return (row as { id: string }).id;
}

async function createSeller(sql: Sql, status = "verified") {
  const userId = await createUser(sql);
  const slug = `s-${rand()}`;
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO seller_profiles (user_id, store_name, slug, verification_status)
    VALUES (${userId}, ${`Store ${slug}`}, ${slug}, ${status}) RETURNING id`;
  return { userId, sellerId: (row as { id: string }).id, slug };
}

interface GbOptions {
  sellerId: string;
  token: string;
  categorySlug?: string;
  status?: string;
  productStatus?: string;
  startsAt?: Date;
  endsAt?: Date;
  minTotal?: number;
  shipping?: number;
  tiers?: { minQuantity: number; unitPriceToman: number }[];
  confirmed?: number[]; // one confirmed participant per entry
  interested?: number[];
  isDemo?: boolean;
}

async function createGroupBuy(sql: Sql, o: GbOptions): Promise<string> {
  const now = Date.now();
  const [category] = await sql<{ id: string; name_fa: string }[]>`
    SELECT id, name_fa FROM categories WHERE slug = ${o.categorySlug ?? "digital"}`;
  const title = `کالا ${o.token}`;
  const [product] = await sql<{ id: string }[]>`
    INSERT INTO products (seller_profile_id, category_id, title, search_text, status, is_demo)
    VALUES (${o.sellerId}, ${(category as { id: string }).id}, ${title},
            ${buildSearchText([title, (category as { name_fa: string }).name_fa])},
            ${o.productStatus ?? "active"}, ${o.isDemo ?? false})
    RETURNING id`;
  const [gb] = await sql<{ id: string }[]>`
    INSERT INTO group_purchases (product_id, status, min_total_quantity, starts_at, ends_at, shipping_fee_toman, is_demo)
    VALUES (${(product as { id: string }).id}, ${o.status ?? "active"}, ${o.minTotal ?? 10},
            ${o.startsAt ?? new Date(now - DAY)}, ${o.endsAt ?? new Date(now + 3 * DAY)}, ${o.shipping ?? 0}, ${o.isDemo ?? false})
    RETURNING id`;
  const id = (gb as { id: string }).id;
  for (const tier of o.tiers ?? [{ minQuantity: 1, unitPriceToman: 1000 }]) {
    await sql`INSERT INTO group_price_tiers (group_purchase_id, min_quantity, unit_price_toman)
              VALUES (${id}, ${tier.minQuantity}, ${tier.unitPriceToman})`;
  }
  for (const quantity of o.confirmed ?? []) {
    const userId = await createUser(sql);
    await sql`INSERT INTO group_participants (group_purchase_id, user_id, quantity, status, confirmed_at)
              VALUES (${id}, ${userId}, ${quantity}, 'confirmed', now())`;
  }
  for (const quantity of o.interested ?? []) {
    const userId = await createUser(sql);
    await sql`INSERT INTO group_participants (group_purchase_id, user_id, quantity, status)
              VALUES (${id}, ${userId}, ${quantity}, 'interested')`;
  }
  return id;
}

function filters(token: string, extra: Partial<ListFilters> = {}): ListFilters {
  return {
    now: new Date(),
    patterns: searchPatterns(token),
    categorySlug: null,
    freeShipping: false,
    sort: "ending_soon",
    limit: 12,
    offset: 0,
    includeDemo: true,
    ...extra,
  };
}

describe.skipIf(!url)("marketplace SQL (postgres)", () => {
  it("lists only publicly visible group buys", async () => {
    const sql = await getSql();
    const token = `vis${rand()}`;
    const seller = await createSeller(sql);
    const unverified = await createSeller(sql, "pending");
    const now = Date.now();

    const visible = await createGroupBuy(sql, { sellerId: seller.sellerId, token, confirmed: [3] });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, status: "draft" });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, status: "cancelled" });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, productStatus: "draft" });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, endsAt: new Date(now - HOUR), startsAt: new Date(now - DAY) });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, startsAt: new Date(now + DAY), endsAt: new Date(now + 2 * DAY) });
    await createGroupBuy(sql, { sellerId: unverified.sellerId, token });

    const { items, total } = await listGroupBuys(sql, filters(token));
    expect(total).toBe(1);
    expect(items.map((i) => i.id)).toEqual([visible]);
    expect(items[0]?.confirmedQuantity).toBe(3);
    await sql.end();
  });

  it("hides demo rows when includeDemo is false", async () => {
    const sql = await getSql();
    const token = `demo${rand()}`;
    const seller = await createSeller(sql);
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, isDemo: true });
    expect((await listGroupBuys(sql, filters(token, { includeDemo: true }))).total).toBe(1);
    expect((await listGroupBuys(sql, filters(token, { includeDemo: false }))).total).toBe(0);
    await sql.end();
  });

  it("searches with AND tokens and treats wildcards literally", async () => {
    const sql = await getSql();
    const token = `srch${rand()}`;
    const seller = await createSeller(sql);
    await createGroupBuy(sql, { sellerId: seller.sellerId, token });

    expect((await listGroupBuys(sql, filters(token))).total).toBe(1);
    expect((await listGroupBuys(sql, filters(`${token} کالا`))).total).toBe(1);
    expect((await listGroupBuys(sql, filters(`${token} inexistent${rand()}`))).total).toBe(0);
    expect((await listGroupBuys(sql, filters("%"))).total).toBe(0); // "%" must not match everything
    expect((await listGroupBuys(sql, filters("_"))).total).toBe(0);
    await sql.end();
  });

  it("filters by category and free shipping", async () => {
    const sql = await getSql();
    const token = `flt${rand()}`;
    const seller = await createSeller(sql);
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, categorySlug: "fashion", shipping: 0 });
    await createGroupBuy(sql, { sellerId: seller.sellerId, token, categorySlug: "digital", shipping: 50_000 });

    expect((await listGroupBuys(sql, filters(token))).total).toBe(2);
    expect((await listGroupBuys(sql, filters(token, { categorySlug: "fashion" }))).total).toBe(1);
    expect((await listGroupBuys(sql, filters(token, { freeShipping: true }))).total).toBe(1);
    const categories = await listCategories(sql);
    expect(categories.some((c) => c.slug === "fashion")).toBe(true);
    await sql.end();
  });

  it("sorts by the CURRENT tier price and paginates", async () => {
    const sql = await getSql();
    const token = `srt${rand()}`;
    const seller = await createSeller(sql);
    // Cheap list price but not reached; expensive one has reached its cheaper tier (current price 500).
    const a = await createGroupBuy(sql, {
      sellerId: seller.sellerId,
      token,
      tiers: [{ minQuantity: 1, unitPriceToman: 900 }, { minQuantity: 50, unitPriceToman: 100 }],
    });
    const b = await createGroupBuy(sql, {
      sellerId: seller.sellerId,
      token,
      tiers: [{ minQuantity: 1, unitPriceToman: 2000 }, { minQuantity: 5, unitPriceToman: 500 }],
      confirmed: [5],
    });
    const asc = await listGroupBuys(sql, filters(token, { sort: "price_asc" }));
    expect(asc.items.map((i) => i.id)).toEqual([b, a]);
    expect(asc.items.map((i) => i.currentUnitPriceToman)).toEqual([500, 900]);
    const desc = await listGroupBuys(sql, filters(token, { sort: "price_desc" }));
    expect(desc.items.map((i) => i.id)).toEqual([a, b]);

    const page1 = await listGroupBuys(sql, filters(token, { limit: 1, offset: 0, sort: "price_asc" }));
    const page2 = await listGroupBuys(sql, filters(token, { limit: 1, offset: 1, sort: "price_asc" }));
    expect(page1.total).toBe(2);
    expect(page1.items).toHaveLength(1);
    expect(page2.items[0]?.id).toBe(a);
    await sql.end();
  });

  it("detail separates confirmed from interested and respects visibility", async () => {
    const sql = await getSql();
    const token = `det${rand()}`;
    const seller = await createSeller(sql);
    const id = await createGroupBuy(sql, { sellerId: seller.sellerId, token, minTotal: 10, confirmed: [4, 2], interested: [7] });
    const draft = await createGroupBuy(sql, { sellerId: seller.sellerId, token, status: "draft" });

    const detail = await getGroupBuyDetail(sql, id, new Date(), true);
    expect(detail?.confirmedQuantity).toBe(6);
    expect(detail?.confirmedBuyers).toBe(2);
    expect(detail?.interestedQuantity).toBe(7);
    expect(detail?.seller.slug).toBe(seller.slug);
    expect(await getGroupBuyDetail(sql, draft, new Date(), true)).toBeNull();
    expect(await getGroupBuyDetail(sql, "00000000-0000-4000-8000-000000000000", new Date(), true)).toBeNull();

    const store = await getStore(sql, seller.slug);
    expect(store?.slug).toBe(seller.slug);
    expect(await getStore(sql, `nope-${rand()}`)).toBeNull();
    await sql.end();
  });

  it("interest: saves, updates, never overrides a confirmed order, withdraws only interest", async () => {
    const sql = await getSql();
    const token = `int${rand()}`;
    const seller = await createSeller(sql);
    const id = await createGroupBuy(sql, { sellerId: seller.sellerId, token });
    const user = await createUser(sql);
    const now = new Date();

    expect(await upsertInterest(sql, { groupBuyId: id, userId: user, quantity: 2, now })).toBe("saved");
    expect(await getParticipation(sql, id, user)).toEqual({ status: "interested", quantity: 2 });
    expect(await upsertInterest(sql, { groupBuyId: id, userId: user, quantity: 5, now })).toBe("saved");
    expect((await getParticipation(sql, id, user))?.quantity).toBe(5);

    expect(await withdrawInterest(sql, { groupBuyId: id, userId: user, now })).toBe(true);
    expect((await getParticipation(sql, id, user))?.status).toBe("withdrawn");
    expect(await withdrawInterest(sql, { groupBuyId: id, userId: user, now })).toBe(false);
    expect(await upsertInterest(sql, { groupBuyId: id, userId: user, quantity: 1, now })).toBe("saved"); // re-activate

    await sql`UPDATE group_participants SET status = 'confirmed', quantity = 3 WHERE group_purchase_id = ${id} AND user_id = ${user}`;
    expect(await upsertInterest(sql, { groupBuyId: id, userId: user, quantity: 9, now })).toBe("already_confirmed");
    expect(await withdrawInterest(sql, { groupBuyId: id, userId: user, now })).toBe(false);
    expect(await getParticipation(sql, id, user)).toEqual({ status: "confirmed", quantity: 3 });

    const ctx = await getInterestContext(sql, id, true);
    expect(ctx?.sellerUserId).toBe(seller.userId);
    expect(ctx?.confirmedQuantity).toBe(3);
    await sql.end();
  });

  it("enforces one participation per user and valid quantities in the database", async () => {
    const sql = await getSql();
    const seller = await createSeller(sql);
    const id = await createGroupBuy(sql, { sellerId: seller.sellerId, token: `con${rand()}` });
    const user = await createUser(sql);
    await sql`INSERT INTO group_participants (group_purchase_id, user_id, quantity) VALUES (${id}, ${user}, 1)`;
    await expect_rejects(sql`INSERT INTO group_participants (group_purchase_id, user_id, quantity) VALUES (${id}, ${user}, 1)`);
    const other = await createUser(sql);
    await expect_rejects(sql`INSERT INTO group_participants (group_purchase_id, user_id, quantity) VALUES (${id}, ${other}, 0)`);
    await expect_rejects(sql`INSERT INTO product_media (product_id, url, alt_text)
      SELECT product_id, 'javascript:alert(1)', 'x' FROM group_purchases WHERE id = ${id}`);
    await sql.end();
  });

  it("settles expired groups once (idempotent): success if confirmed >= threshold, else failed", async () => {
    const sql = await getSql();
    const seller = await createSeller(sql);
    const now = Date.now();
    const base = { sellerId: seller.sellerId, startsAt: new Date(now - 5 * DAY), endsAt: new Date(now - HOUR) };
    const ok = await createGroupBuy(sql, { ...base, token: `set${rand()}`, minTotal: 5, confirmed: [3, 3] });
    const failed = await createGroupBuy(sql, { ...base, token: `set${rand()}`, minTotal: 10, confirmed: [2] });
    const open = await createGroupBuy(sql, { sellerId: seller.sellerId, token: `set${rand()}` });

    const first = await settleExpiredGroupBuys(sql, new Date());
    const byId = new Map(first.map((r) => [r.id, r.status]));
    expect(byId.get(ok)).toBe("closed_successful");
    expect(byId.get(failed)).toBe("expired_failed");
    expect(byId.has(open)).toBe(false);

    const second = await settleExpiredGroupBuys(sql, new Date());
    expect(second.some((r) => r.id === ok || r.id === failed)).toBe(false);
    await sql.end();
  });
});

async function expect_rejects(promise: PromiseLike<unknown>): Promise<void> {
  let rejected = false;
  try {
    await promise;
  } catch {
    rejected = true;
  }
  expect(rejected).toBe(true);
}
