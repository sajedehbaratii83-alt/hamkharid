import path from "node:path";
import { describe, expect, it } from "vitest";
import type postgres from "postgres";
import type { ListingInput } from "../domain/listing";
import type { SellerRegistrationInput } from "../domain/seller-onboarding";
import { resolveReport, updateTicket } from "../admin/queries";
import { createReport } from "../reports/queries";
import { createTicket } from "../support/queries";
import { insertNotification } from "../notifications/queries";
import { cancelListing, createListing, registerSeller, reviewSeller } from "./queries";

/**
 * Phase 6 SQL against a REAL PostgreSQL database (skipped when TEST_DATABASE_URL is not set):
 *   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hamkharid_test npm test
 * Use a throw-away database.
 */
const url = process.env.TEST_DATABASE_URL;
type Sql = postgres.Sql;
const rand = () => Math.random().toString(36).slice(2, 10);

async function getSql(): Promise<Sql> {
  const postgresModule = (await import("postgres")).default;
  const { runMigrations } = await import("../db/migrate");
  const sql = postgresModule(url as string, { max: 8, onnotice: () => {} });
  await runMigrations(sql, path.join(process.cwd(), "src", "db", "migrations"));
  return sql;
}

async function createUser(sql: Sql): Promise<string> {
  let digits = "";
  for (let i = 0; i < 9; i++) digits += Math.floor(Math.random() * 10);
  const [row] = await sql<{ id: string }[]>`INSERT INTO users (phone_e164, phone_verified_at) VALUES (${`+989${digits}`}, now()) RETURNING id`;
  return (row as { id: string }).id;
}

const registration = (token: string): SellerRegistrationInput => ({
  storeName: `فروشگاه ${token}`, city: "مشهد", description: null, serviceRegions: null,
  legalName: "علی رضایی", businessType: "individual", licenseNumber: null,
});

const listingInput = (token: string, categorySlug: string): ListingInput => ({
  product: { title: `کتری ${token}`, brand: null, model: null, categorySlug, description: "کتری استیل با گارانتی", warrantyMonths: 12 },
  group: {
    durationDays: 14, minTotalQuantity: 30, maxTotalQuantity: null, minPerBuyer: 1, maxPerBuyer: null, shippingFeeToman: 0,
    deliveryDaysMin: null, deliveryDaysMax: null, coverage: null, referencePriceToman: 2_000_000,
    tiers: [{ minQuantity: 1, unitPriceToman: 1_650_000 }, { minQuantity: 40, unitPriceToman: 1_500_000 }],
  },
});

async function verifiedSeller(sql: Sql) {
  const userId = await createUser(sql);
  const admin = await createUser(sql);
  const reg = await registerSeller(sql, { userId, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
  if (!reg.ok) throw new Error("register failed");
  await reviewSeller(sql, { sellerProfileId: reg.sellerProfileId, reviewerUserId: admin, action: "approve", note: null, now: new Date() });
  return { userId, admin, sellerId: reg.sellerProfileId };
}

describe.skipIf(!url)("Phase 6 SQL (postgres)", () => {
  it("seller onboarding: register -> pending -> approve; duplicate/invalid moves are refused", async () => {
    const sql = await getSql();
    const userId = await createUser(sql);
    const admin = await createUser(sql);
    const reg = await registerSeller(sql, { userId, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    const again = await registerSeller(sql, { userId, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
    expect(again).toEqual({ ok: false, code: "pending_already" });

    const roles = await sql<{ role: string }[]>`SELECT role FROM user_roles WHERE user_id = ${userId}`;
    expect(roles.map((r) => r.role)).toContain("seller");

    expect(await reviewSeller(sql, { sellerProfileId: reg.sellerProfileId, reviewerUserId: admin, action: "reject", note: null, now: new Date() })).toEqual({ ok: false, code: "reason_required" });
    expect(await reviewSeller(sql, { sellerProfileId: reg.sellerProfileId, reviewerUserId: admin, action: "suspend", note: "x", now: new Date() })).toEqual({ ok: false, code: "invalid_transition" });

    const approved = await reviewSeller(sql, { sellerProfileId: reg.sellerProfileId, reviewerUserId: admin, action: "approve", note: null, now: new Date() });
    expect(approved).toEqual({ ok: true, newStatus: "verified" });
    const notes = await sql<{ kind: string }[]>`SELECT kind FROM notifications WHERE user_id = ${userId} ORDER BY created_at`;
    expect(notes.map((n) => n.kind)).toEqual(["seller_submitted", "seller_verified"]);
    const audit = await sql`SELECT 1 FROM audit_logs WHERE entity_id = ${reg.sellerProfileId} AND action = 'seller.approve'`;
    expect(audit.length).toBe(1);
  });

  it("a rejected seller can fix the data and re-submit", async () => {
    const sql = await getSql();
    const userId = await createUser(sql);
    const admin = await createUser(sql);
    const reg = await registerSeller(sql, { userId, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
    if (!reg.ok) throw new Error("register");
    await reviewSeller(sql, { sellerProfileId: reg.sellerProfileId, reviewerUserId: admin, action: "reject", note: "مدارک ناقص", now: new Date() });
    const retry = await registerSeller(sql, { userId, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
    expect(retry).toEqual({ ok: true, sellerProfileId: reg.sellerProfileId });
    const [sp] = await sql<{ verification_status: string }[]>`SELECT verification_status FROM seller_profiles WHERE id = ${reg.sellerProfileId}`;
    expect(sp?.verification_status).toBe("pending");
  });

  it("listings: only a verified seller can publish; cancel works only for the owner of an untouched listing", async () => {
    const sql = await getSql();
    const [cat] = await sql<{ slug: string }[]>`SELECT slug FROM categories WHERE is_active = true LIMIT 1`;
    const slug = (cat as { slug: string }).slug;

    const pendingUser = await createUser(sql);
    const pending = await registerSeller(sql, { userId: pendingUser, data: registration(rand()), slug: `shop-${rand()}`, now: new Date() });
    if (!pending.ok) throw new Error("register");
    expect(await createListing(sql, { sellerProfileId: pending.sellerProfileId, data: listingInput(rand(), slug), imageUrls: [], now: new Date() })).toEqual({ ok: false, code: "not_verified" });

    const seller = await verifiedSeller(sql);
    const created = await createListing(sql, { sellerProfileId: seller.sellerId, data: listingInput(rand(), slug), imageUrls: [], now: new Date() });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const tiers = await sql`SELECT 1 FROM group_price_tiers WHERE group_purchase_id = ${created.groupBuyId}`;
    expect(tiers.length).toBe(2);

    const other = await verifiedSeller(sql);
    expect(await cancelListing(sql, { groupBuyId: created.groupBuyId, sellerProfileId: other.sellerId, now: new Date() })).toEqual({ ok: false, code: "not_found" });
    expect(await cancelListing(sql, { groupBuyId: created.groupBuyId, sellerProfileId: seller.sellerId, now: new Date() })).toEqual({ ok: true });
    expect(await cancelListing(sql, { groupBuyId: created.groupBuyId, sellerProfileId: seller.sellerId, now: new Date() })).toEqual({ ok: false, code: "not_cancellable_status" });
  });

  it("reports: one live report per user; removing a group buy hides its product and notifies the seller", async () => {
    const sql = await getSql();
    const [cat] = await sql<{ slug: string }[]>`SELECT slug FROM categories WHERE is_active = true LIMIT 1`;
    const seller = await verifiedSeller(sql);
    const created = await createListing(sql, { sellerProfileId: seller.sellerId, data: listingInput(rand(), (cat as { slug: string }).slug), imageUrls: [], now: new Date() });
    if (!created.ok) throw new Error("listing");
    const reporter = await createUser(sql);
    const moderator = await createUser(sql);

    expect(await createReport(sql, { userId: reporter, entityType: "group_purchase", entityId: created.groupBuyId, reason: "fraud", details: null })).toEqual({ ok: true });
    expect(await createReport(sql, { userId: reporter, entityType: "group_purchase", entityId: created.groupBuyId, reason: "fraud", details: null })).toEqual({ ok: false, code: "duplicate" });

    const [report] = await sql<{ id: string }[]>`SELECT id FROM content_reports WHERE entity_id = ${created.groupBuyId}`;
    const done = await resolveReport(sql, { reportId: (report as { id: string }).id, reviewerUserId: moderator, outcome: "remove", note: "test", now: new Date() });
    expect(done).toEqual({ ok: true });
    const [product] = await sql<{ status: string }[]>`SELECT status FROM products WHERE id = ${created.productId}`;
    expect(product?.status).toBe("removed");
    const note = await sql`SELECT 1 FROM notifications WHERE user_id = ${seller.userId} AND kind = 'content_removed'`;
    expect(note.length).toBe(1);

    // closed report cannot be resolved twice
    expect(await resolveReport(sql, { reportId: (report as { id: string }).id, reviewerUserId: moderator, outcome: "dismiss", note: null, now: new Date() })).toEqual({ ok: false, code: "not_found" });
  });

  it("reports on sellers cannot be 'removed' (handled through verification)", async () => {
    const sql = await getSql();
    const seller = await verifiedSeller(sql);
    const moderator = await createUser(sql);
    const [r] = await sql<{ id: string }[]>`
      INSERT INTO content_reports (reporter_user_id, entity_type, entity_id, reason) VALUES (${await createUser(sql)}, 'seller', ${seller.sellerId}, 'fraud') RETURNING id`;
    expect(await resolveReport(sql, { reportId: (r as { id: string }).id, reviewerUserId: moderator, outcome: "remove", note: null, now: new Date() })).toEqual({ ok: false, code: "removal_unsupported" });
  });

  it("notifications: only internal links are accepted, by code and by the database", async () => {
    const sql = await getSql();
    const userId = await createUser(sql);
    await insertNotification(sql, { userId, kind: "ticket_updated", params: { subject: "x", status: "y" }, link: "https://evil.example" });
    const [row] = await sql<{ link: string | null }[]>`SELECT link FROM notifications WHERE user_id = ${userId}`;
    expect(row?.link).toBeNull();
    await expect(sql`INSERT INTO notifications (user_id, kind, link) VALUES (${userId}, 'ticket_updated', '//evil.example')`).rejects.toThrow();
    await expect(sql`INSERT INTO notifications (user_id, kind) VALUES (${userId}, 'made_up')`).rejects.toThrow();
  });

  it("tickets: limited open tickets, order must belong to the user, update notifies", async () => {
    const sql = await getSql();
    const userId = await createUser(sql);
    const staff = await createUser(sql);
    const base = { userId, category: "other", subject: "مشکل", body: "توضیح کافی درباره‌ی مشکل", orderId: null, now: new Date() };
    expect(await createTicket(sql, { ...base, orderId: "00000000-0000-4000-8000-000000000000" })).toEqual({ ok: false, code: "order_invalid" });
    let firstId = "";
    for (let i = 0; i < 5; i++) {
      const t = await createTicket(sql, base);
      expect(t.ok).toBe(true);
      if (t.ok && i === 0) firstId = t.id;
    }
    expect(await createTicket(sql, base)).toEqual({ ok: false, code: "too_many" });
    expect(await updateTicket(sql, { ticketId: firstId, handlerUserId: staff, status: "resolved", note: "حل شد", statusLabel: "حل‌شده", now: new Date() })).toEqual({ ok: true });
    const n = await sql`SELECT 1 FROM notifications WHERE user_id = ${userId} AND kind = 'ticket_updated'`;
    expect(n.length).toBe(1);
  });
});
