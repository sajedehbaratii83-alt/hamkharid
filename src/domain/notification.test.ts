import { describe, expect, it } from "vitest";
import { fa } from "@/messages/fa";
import { NOTIFICATION_KINDS, fillTemplate, isInternalPath, isNotificationKind, sanitizeParams } from "./notification";

describe("isInternalPath", () => {
  it("accepts internal paths", () => {
    expect(isInternalPath("/account/orders/123")).toBe(true);
    expect(isInternalPath("/requests/abc?x=1")).toBe(true);
  });
  it("rejects anything that could leave the site", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "/a b", "", "/", "/a//b"]) {
      expect(isInternalPath(bad)).toBe(false);
    }
  });
  it("rejects very long paths", () => {
    expect(isInternalPath("/" + "a".repeat(400))).toBe(false);
  });
});

describe("sanitizeParams / fillTemplate", () => {
  it("keeps short plain values and drops the rest", () => {
    const p = sanitizeParams({ item: "  کتری\u0000 ", n: 3, bad: { x: 1 }, "bad key": "x", nan: NaN });
    expect(p).toEqual({ item: "کتری", n: 3 });
  });
  it("truncates long strings", () => {
    expect(String(sanitizeParams({ item: "x".repeat(500) }).item).length).toBe(120);
  });
  it("fills placeholders and never prints 'undefined'", () => {
    expect(fillTemplate("سفارش {item} ({code})", { item: "کتری" })).toBe("سفارش کتری ()");
  });
});

describe("templates", () => {
  it("every kind has a Persian title and body", () => {
    for (const kind of NOTIFICATION_KINDS) {
      const t = fa.notifications.kinds[kind];
      expect(t.title.length).toBeGreaterThan(2);
      expect(t.body.length).toBeGreaterThan(2);
    }
  });
  it("isNotificationKind guards unknown values", () => {
    expect(isNotificationKind("order_shipped")).toBe(true);
    expect(isNotificationKind("hack")).toBe(false);
  });
});
