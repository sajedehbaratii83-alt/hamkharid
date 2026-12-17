import path from "node:path";
import { describe, expect, it } from "vitest";
import type postgres from "postgres";
import type { OfferInput, RequestInput } from "../domain/request.schema";
import { searchPatterns } from "../marketplace/params";
import {
  cancelRequest,
  createRequest,
  expireRequests,
  getMySupport,
  getOwnOffer,
  getRequestDetail,
  getSellerIdentity,
  listMyOffers,
  listMyRequests,
  listOffersForOwner,
  listOpenRequests,
  selectOffer,
  submitOffer,
  unselectOffer,
  updateRequest,
  upsertSupport,
  withdrawOffer,
  withdrawSupport,
  type RequestListFilters,
} from "./queries";

/**
 * Runs the request/offer SQL against a REAL PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hamkharid_test npm test
 * Use a throw-away database. Each test uses its own random title token.
 */
const url = process.env.TEST_DATABASE_URL;
const DAY = 24 * 3600 * 1000;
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

async function createSeller(sql: Sql, verification = "verified") {
  const userId = await createUser(sql);
  await sql`INSERT INTO user_roles (user_id, role) VALUES (${userId}, 'seller') ON CONFLICT DO NOTHING`;
  const slug = `s-${rand()}`;
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO seller_profiles (user_id, store_name, slug, verification_status)
    VALUES (${userId}, ${`Store ${slug}`}, ${slug}, ${verification}) RETURNING id`;
  return { userId, sellerId: (row as { id: string }).id };
}

function requestInput(token: string, patch: Partial<RequestInput> = {}): RequestInput {
  return {
    title: `درخواست ${token}`,
    categorySlug: "digital",
    brand: null,
    model: null,
    referenceUrl: null,
    description: "",
    notes: "",
    quantity: 10,
    unit: "piece",
    flexibleQuantity: false,
    targetUnitPriceToman: 1_500_000,
    maxUnitPriceToman: 1_700_000,
    priceNegotiable: false,
    deliveryCity: "مشهد",
    deliveryMethod: "shipping",
    neededWithinDays: 10,
    urgency: "normal",
    expiresInDays: 14,
    ...patch,
  };
}

function offerInput(patch: Partial<OfferInput> = {}): OfferInput {
  return {
    minQuantity: 5,
    availableQuantity: 50,
    tiers: [{ minQuantity: 5, unitPriceToman: 1_500_000 }],
    shippingFeeToman: 100_000,
    deliveryDays: 5,
    warrantyMonths: 12,
    validityDays: 3,
    terms: "",
    ...patch,
  };
}

async function makeRequest(sql: Sql, userId: string, token: string, patch: Partial<RequestInput> = {}, now = new Date()): Promise<string> {
  const result = await createRequest(sql, { userId, data: requestInput(token, patch), now, maxOpen: 1000 });
  if (!result.ok) throw new Error(`createRequest failed: ${result.code}`);
  return result.id;
}

async function makeOffer(
  sql: Sql,
  requestId: string,
  seller: { userId: string; sellerId: string },
  patch: Partial<OfferInput> = {},
  now = new Date(),
) {
  return submitOffer(sql, { requestId, sellerProfileId: seller.sellerId, sellerUserId: seller.userId, data: offerInput(patch), now });
}

function filters(token: string, extra: Partial<RequestListFilters> = {}): RequestListFilters {
  return {
    now: new Date(),
    patterns: searchPatterns(token),
    categorySlug: null,
    city: null,
    sort: "newest",
    limit: 20,
    offset: 0,
    includeDemo: true,
    viewerSellerId: null,
    ...extra,
  };
}

describe.skipIf(!url)("requests & offers SQL (postgres)", () => {
  it("lists only open, unexpired requests and exposes only the NUMBER of offers", async () => {
    const sql = await getSql();
    const token = `lst${rand()}`;
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);

    const open = await makeRequest(sql, buyer, token);
    const cancelled = await makeRequest(sql, buyer, token);
    await cancelRequest(sql, { requestId: cancelled, userId: buyer, now: new Date() });
    const expired = await makeRequest(sql, buyer, token, {}, new Date(Date.now() - 20 * DAY)); // expires 6 days ago
    await makeOffer(sql, open, seller);

    const { items, total } = await listOpenRequests(sql, filters(token));
    expect(total).toBe(1);
    expect(items.map((i) => i.id)).toEqual([open]);
    expect(items[0]?.activeOfferCount).toBe(1);
    expect(items[0]?.displayStatus).toBe("receiving_offers");
    expect(JSON.stringify(items[0])).not.toContain(buyer); // no buyer identity in public rows
    expect(items.some((i) => i.id === expired)).toBe(false);
    await sql.end();
  });

  it("filters by city/category and hides demo rows when asked; seller sees their own offer status", async () => {
    const sql = await getSql();
    const token = `flt${rand()}`;
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);
    const a = await makeRequest(sql, buyer, token, { deliveryCity: "تهران", categorySlug: "fashion" });
    await makeRequest(sql, buyer, token, { deliveryCity: "مشهد" });
    await makeOffer(sql, a, seller);

    expect((await listOpenRequests(sql, filters(token))).total).toBe(2);
    expect((await listOpenRequests(sql, filters(token, { city: "تهران" }))).total).toBe(1);
    expect((await listOpenRequests(sql, filters(token, { categorySlug: "fashion" }))).total).toBe(1);

    const mine = await listOpenRequests(sql, filters(token, { viewerSellerId: seller.sellerId }));
    expect(mine.items.find((i) => i.id === a)?.myOfferStatus).toBe("submitted");
    expect(mine.items.filter((i) => i.myOfferStatus !== null)).toHaveLength(1);

    await sql`UPDATE buyer_requests SET is_demo = true WHERE id = ${a}`;
    expect((await listOpenRequests(sql, filters(token, { includeDemo: false }))).total).toBe(1);
    await sql.end();
  });

  it("detail visibility: cancelled only for the owner, removed for nobody", async () => {
    const sql = await getSql();
    const token = `vis${rand()}`;
    const buyer = await createUser(sql);
    const stranger = await createUser(sql);
    const id = await makeRequest(sql, buyer, token);
    const ctx = { id, now: new Date(), includeDemo: true, viewerSellerId: null };

    expect((await getRequestDetail(sql, { ...ctx, viewerUserId: null }))?.id).toBe(id);
    await cancelRequest(sql, { requestId: id, userId: buyer, now: new Date() });
    expect(await getRequestDetail(sql, { ...ctx, viewerUserId: null })).toBeNull();
    expect(await getRequestDetail(sql, { ...ctx, viewerUserId: stranger })).toBeNull();
    expect((await getRequestDetail(sql, { ...ctx, viewerUserId: buyer }))?.status).toBe("cancelled");

    await sql`UPDATE buyer_requests SET status = 'removed' WHERE id = ${id}`;
    expect(await getRequestDetail(sql, { ...ctx, viewerUserId: buyer })).toBeNull();
    await sql.end();
  });

  it("offers are confidential: only the owner (or the offering seller) can read them", async () => {
    const sql = await getSql();
    const token = `cnf${rand()}`;
    const buyer = await createUser(sql);
    const stranger = await createUser(sql);
    const s1 = await createSeller(sql);
    const s2 = await createSeller(sql);
    const id = await makeRequest(sql, buyer, token);
    await makeOffer(sql, id, s1);
    await makeOffer(sql, id, s2);
    const now = new Date();

    expect(await listOffersForOwner(sql, { requestId: id, ownerUserId: buyer, now })).toHaveLength(2);
    expect(await listOffersForOwner(sql, { requestId: id, ownerUserId: stranger, now })).toHaveLength(0);
    expect(await listOffersForOwner(sql, { requestId: id, ownerUserId: s1.userId, now })).toHaveLength(0); // a competing seller sees nothing

    expect((await getOwnOffer(sql, { requestId: id, sellerProfileId: s1.sellerId }))?.sellerProfileId).toBe(s1.sellerId);
    const mine = await listMyOffers(sql, { sellerProfileId: s1.sellerId });
    expect(mine.filter((o) => o.requestId === id)).toHaveLength(1);
    expect((await getSellerIdentity(sql, s1.userId))?.verified).toBe(true);
    expect(await getSellerIdentity(sql, buyer)).toBeNull();
    await sql.end();
  });

  it("submitOffer: create, edit (version++), withdraw, re-submit; never on own/closed requests; one per seller", async () => {
    const sql = await getSql();
    const token = `off${rand()}`;
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);
    const id = await makeRequest(sql, buyer, token);

    const first = await makeOffer(sql, id, seller);
    expect(first).toMatchObject({ ok: true, created: true, version: 1 });
    const edited = await makeOffer(sql, id, seller, { shippingFeeToman: 0, tiers: [{ minQuantity: 5, unitPriceToman: 1_400_000 }] });
    expect(edited).toMatchObject({ ok: true, created: false, version: 2 });
    const own = await getOwnOffer(sql, { requestId: id, sellerProfileId: seller.sellerId });
    expect(own?.tiers).toEqual([{ minQuantity: 5, unitPriceToman: 1_400_000 }]);
    const counted = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM seller_offers WHERE request_id = ${id}`;
    expect(counted[0]?.n).toBe(1);

    expect(await withdrawOffer(sql, { requestId: id, sellerProfileId: seller.sellerId, now: new Date() })).toBe(true);
    expect(await withdrawOffer(sql, { requestId: id, sellerProfileId: seller.sellerId, now: new Date() })).toBe(false);
    expect(await makeOffer(sql, id, seller)).toMatchObject({ ok: true, version: 4 });

    const ownSeller = await createSeller(sql);
    const ownReq = await makeRequest(sql, ownSeller.userId, `${token}x`);
    expect(await makeOffer(sql, ownReq, ownSeller)).toEqual({ ok: false, code: "own_request" });

    const expired = await makeRequest(sql, buyer, `${token}y`, {}, new Date(Date.now() - 20 * DAY));
    expect(await makeOffer(sql, expired, seller)).toEqual({ ok: false, code: "request_not_open" });
    await sql.end();
  });

  it("selectOffer: success, wrong version, ineligible, wrong owner; selected offers are locked", async () => {
    const sql = await getSql();
    const token = `sel${rand()}`;
    const buyer = await createUser(sql);
    const other = await createUser(sql);
    const s1 = await createSeller(sql);
    const s2 = await createSeller(sql);
    const id = await makeRequest(sql, buyer, token, { quantity: 10 });

    const ok = await makeOffer(sql, id, s1);
    const tooBig = await makeOffer(sql, id, s2, { minQuantity: 30, availableQuantity: 60, tiers: [{ minQuantity: 30, unitPriceToman: 1_000_000 }] });
    if (!ok.ok || !tooBig.ok) throw new Error("setup failed");
    const now = new Date();

    expect(await selectOffer(sql, { requestId: id, offerId: ok.offerId, ownerUserId: other, seenVersion: 1, now })).toEqual({ ok: false, code: "not_found" });
    expect(await selectOffer(sql, { requestId: id, offerId: ok.offerId, ownerUserId: buyer, seenVersion: 99, now })).toEqual({ ok: false, code: "offer_changed" });
    expect(await selectOffer(sql, { requestId: id, offerId: tooBig.offerId, ownerUserId: buyer, seenVersion: 1, now })).toEqual({ ok: false, code: "offer_not_eligible" });

    expect(await selectOffer(sql, { requestId: id, offerId: ok.offerId, ownerUserId: buyer, seenVersion: 1, now })).toEqual({ ok: true });
    const detail = await getRequestDetail(sql, { id, now, includeDemo: true, viewerUserId: buyer, viewerSellerId: null });
    expect(detail?.status).toBe("offer_selected");
    expect(detail?.selectedOfferId).toBe(ok.offerId);

    // Locked for the seller, closed for others, not selectable twice.
    expect(await makeOffer(sql, id, s1, { shippingFeeToman: 1 })).toEqual({ ok: false, code: "request_not_open" });
    expect(await withdrawOffer(sql, { requestId: id, sellerProfileId: s1.sellerId, now })).toBe(false);
    expect(await makeOffer(sql, id, s2)).toEqual({ ok: false, code: "request_not_open" });
    expect(await selectOffer(sql, { requestId: id, offerId: ok.offerId, ownerUserId: buyer, seenVersion: 1, now })).toEqual({ ok: false, code: "request_not_open" });

    // Unselect returns to open and the offer to "submitted".
    expect(await unselectOffer(sql, { requestId: id, ownerUserId: other, now })).toEqual({ ok: false, code: "not_found" });
    expect(await unselectOffer(sql, { requestId: id, ownerUserId: buyer, now })).toEqual({ ok: true });
    expect(await unselectOffer(sql, { requestId: id, ownerUserId: buyer, now })).toEqual({ ok: false, code: "not_selected" });
    expect((await getOwnOffer(sql, { requestId: id, sellerProfileId: s1.sellerId }))?.status).toBe("submitted");
    await sql.end();
  });

  it("two simultaneous selections on one request: exactly one wins", async () => {
    const sql = await getSql();
    const token = `rac${rand()}`;
    const buyer = await createUser(sql);
    const s1 = await createSeller(sql);
    const s2 = await createSeller(sql);
    const id = await makeRequest(sql, buyer, token);
    const a = await makeOffer(sql, id, s1);
    const b = await makeOffer(sql, id, s2);
    if (!a.ok || !b.ok) throw new Error("setup failed");

    const now = new Date();
    const results = await Promise.all([
      selectOffer(sql, { requestId: id, offerId: a.offerId, ownerUserId: buyer, seenVersion: 1, now }),
      selectOffer(sql, { requestId: id, offerId: b.offerId, ownerUserId: buyer, seenVersion: 1, now }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const selected = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM seller_offers WHERE request_id = ${id} AND status = 'selected'`;
    expect(selected[0]?.n).toBe(1);
    await sql.end();
  });

  it("cancelling a request with a selected offer resets the offer and clears the link", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);
    const id = await makeRequest(sql, buyer, `can${rand()}`);
    const offer = await makeOffer(sql, id, seller);
    if (!offer.ok) throw new Error("setup failed");
    await selectOffer(sql, { requestId: id, offerId: offer.offerId, ownerUserId: buyer, seenVersion: 1, now: new Date() });

    expect(await cancelRequest(sql, { requestId: id, userId: await createUser(sql), now: new Date() })).toEqual({ ok: false, code: "not_found" });
    expect(await cancelRequest(sql, { requestId: id, userId: buyer, now: new Date() })).toEqual({ ok: true });
    expect(await cancelRequest(sql, { requestId: id, userId: buyer, now: new Date() })).toEqual({ ok: false, code: "not_cancellable" });
    const [row] = await sql<{ status: string; selected_offer_id: string | null }[]>`SELECT status, selected_offer_id FROM buyer_requests WHERE id = ${id}`;
    expect(row).toEqual({ status: "cancelled", selected_offer_id: null });
    expect((await getOwnOffer(sql, { requestId: id, sellerProfileId: seller.sellerId }))?.status).toBe("submitted");
    await sql.end();
  });

  it("database constraints reject inconsistent states", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);
    const a = await makeRequest(sql, buyer, `con${rand()}`);
    const b = await makeRequest(sql, buyer, `con${rand()}`);
    const offerOnA = await makeOffer(sql, a, seller);
    if (!offerOnA.ok) throw new Error("setup failed");

    const rejects = async (promise: PromiseLike<unknown>) => {
      let failed = false;
      try {
        await promise;
      } catch {
        failed = true;
      }
      expect(failed).toBe(true);
    };
    // "selected" without a selected offer
    await rejects(sql`UPDATE buyer_requests SET status = 'offer_selected' WHERE id = ${a}`);
    // an offer from ANOTHER request cannot be selected (composite foreign key)
    await rejects(sql`UPDATE buyer_requests SET status = 'offer_selected', selected_offer_id = ${offerOnA.offerId} WHERE id = ${b}`);
    // price order, https-only links, offer ranges, supporter quantity
    await rejects(sql`UPDATE buyer_requests SET target_unit_price_toman = 100, max_unit_price_toman = 50 WHERE id = ${a}`);
    await rejects(sql`UPDATE buyer_requests SET reference_url = 'javascript:alert(1)' WHERE id = ${a}`);
    await rejects(sql`UPDATE seller_offers SET available_quantity = 1, min_quantity = 5 WHERE id = ${offerOnA.offerId}`);
    await rejects(sql`UPDATE seller_offers SET delivery_days = 0 WHERE id = ${offerOnA.offerId}`);
    await rejects(sql`INSERT INTO offer_price_tiers (offer_id, min_quantity, unit_price_toman) VALUES (${offerOnA.offerId}, 5, 1)`); // duplicate tier
    await sql.end();
  });

  it("supporters: add/update/withdraw, never the owner, never on a closed request; demand adds up", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const u1 = await createUser(sql);
    const u2 = await createUser(sql);
    const id = await makeRequest(sql, buyer, `sup${rand()}`, { quantity: 10 });
    const now = new Date();

    expect(await upsertSupport(sql, { requestId: id, userId: buyer, quantity: 3, now })).toBe(false); // owner
    expect(await upsertSupport(sql, { requestId: id, userId: u1, quantity: 5, now })).toBe(true);
    expect(await upsertSupport(sql, { requestId: id, userId: u1, quantity: 7, now })).toBe(true); // update
    expect(await upsertSupport(sql, { requestId: id, userId: u2, quantity: 4, now })).toBe(true);
    expect(await getMySupport(sql, { requestId: id, userId: u1 })).toEqual({ quantity: 7 });

    const detail = await getRequestDetail(sql, { id, now, includeDemo: true, viewerUserId: null, viewerSellerId: null });
    expect(detail?.demandQuantity).toBe(21);
    expect(detail?.buyerCount).toBe(3);

    expect(await withdrawSupport(sql, { requestId: id, userId: u1, now })).toBe(true);
    expect(await withdrawSupport(sql, { requestId: id, userId: u1, now })).toBe(false);
    expect((await getRequestDetail(sql, { id, now, includeDemo: true, viewerUserId: null, viewerSellerId: null }))?.demandQuantity).toBe(14);

    await cancelRequest(sql, { requestId: id, userId: buyer, now });
    expect(await upsertSupport(sql, { requestId: id, userId: u1, quantity: 2, now })).toBe(false);
    await sql.end();
  });

  it("updateRequest: all fields editable without offers; core fields locked once offers exist; only the owner", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const other = await createUser(sql);
    const seller = await createSeller(sql);
    const token = `upd${rand()}`;
    const id = await makeRequest(sql, buyer, token, { quantity: 10 });
    const now = new Date();

    const free = await updateRequest(sql, { requestId: id, userId: buyer, now, data: requestInput(token, { title: `عنوان جدید ${token}`, quantity: 20, categorySlug: "fashion" }) });
    expect(free).toEqual({ ok: true });
    let detail = await getRequestDetail(sql, { id, now, includeDemo: true, viewerUserId: buyer, viewerSellerId: null });
    expect(detail?.quantity).toBe(20);
    expect(detail?.categorySlug).toBe("fashion");

    expect(await updateRequest(sql, { requestId: id, userId: other, now, data: requestInput(token) })).toEqual({ ok: false, code: "not_found" });

    await makeOffer(sql, id, seller);
    const locked = await updateRequest(sql, {
      requestId: id,
      userId: buyer,
      now,
      data: requestInput(token, { title: "تغییر ممنوع", quantity: 99, categorySlug: "digital", deliveryCity: "تهران", description: "جدید" }),
    });
    expect(locked).toEqual({ ok: true });
    detail = await getRequestDetail(sql, { id, now, includeDemo: true, viewerUserId: buyer, viewerSellerId: null });
    expect(detail?.title).toBe(`عنوان جدید ${token}`); // unchanged
    expect(detail?.quantity).toBe(20); // unchanged
    expect(detail?.categorySlug).toBe("fashion"); // unchanged
    expect(detail?.deliveryCity).toBe("تهران"); // editable field changed
    expect(detail?.description).toBe("جدید");

    const result = await selectOffer(sql, { requestId: id, offerId: (await getOwnOffer(sql, { requestId: id, sellerProfileId: seller.sellerId }))?.id as string, ownerUserId: buyer, seenVersion: 1, now });
    expect(result).toEqual({ ok: true });
    expect(await updateRequest(sql, { requestId: id, userId: buyer, now, data: requestInput(token) })).toEqual({ ok: false, code: "not_editable" });
    await sql.end();
  });

  it("enforces the maximum number of open requests per user and the category", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const now = new Date();
    for (let i = 0; i < 3; i++) await createRequest(sql, { userId: buyer, data: requestInput(`max${rand()}`), now, maxOpen: 3 });
    expect(await createRequest(sql, { userId: buyer, data: requestInput(`max${rand()}`), now, maxOpen: 3 })).toEqual({ ok: false, code: "too_many_open" });
    expect(await createRequest(sql, { userId: await createUser(sql), data: requestInput("x", { categorySlug: "no-such-category" }), now, maxOpen: 3 })).toEqual({ ok: false, code: "category_invalid" });
    expect((await listMyRequests(sql, { userId: buyer, now })).length).toBe(3);
    await sql.end();
  });

  it("expireRequests persists expiry once (idempotent) and leaves selected requests alone", async () => {
    const sql = await getSql();
    const buyer = await createUser(sql);
    const seller = await createSeller(sql);
    const stale = await makeRequest(sql, buyer, `exp${rand()}`, {}, new Date(Date.now() - 20 * DAY));
    const fresh = await makeRequest(sql, buyer, `exp${rand()}`);
    const selected = await makeRequest(sql, buyer, `exp${rand()}`);
    const offer = await makeOffer(sql, selected, seller);
    if (!offer.ok) throw new Error("setup failed");
    await selectOffer(sql, { requestId: selected, offerId: offer.offerId, ownerUserId: buyer, seenVersion: 1, now: new Date() });
    await sql`UPDATE buyer_requests SET expires_at = now() - interval '1 day', created_at = now() - interval '5 day' WHERE id = ${selected}`;

    const first = await expireRequests(sql, new Date());
    expect(first).toContain(stale);
    expect(first).not.toContain(fresh);
    expect(first).not.toContain(selected);
    expect((await expireRequests(sql, new Date())).includes(stale)).toBe(false);
    await sql.end();
  });
});
