import { describe, expect, it } from "vitest";
import { can } from "./permissions";

describe("admin permissions", () => {
  it("buyers and sellers get nothing", () => {
    for (const p of ["admin.access", "sellers.review", "reports.handle", "tickets.handle", "audit.view"] as const) {
      expect(can(["buyer", "seller"], p)).toBe(false);
    }
  });
  it("moderators only handle reports", () => {
    expect(can(["moderator"], "admin.access")).toBe(true);
    expect(can(["moderator"], "reports.handle")).toBe(true);
    expect(can(["moderator"], "sellers.review")).toBe(false);
    expect(can(["moderator"], "tickets.handle")).toBe(false);
    expect(can(["moderator"], "audit.view")).toBe(false);
  });
  it("support only handles tickets", () => {
    expect(can(["support"], "tickets.handle")).toBe(true);
    expect(can(["support"], "reports.handle")).toBe(false);
    expect(can(["support"], "sellers.review")).toBe(false);
  });
  it("admin and super_admin can do everything", () => {
    for (const role of ["admin", "super_admin"] as const) {
      for (const p of ["admin.access", "sellers.review", "reports.handle", "tickets.handle", "audit.view"] as const) {
        expect(can([role], p)).toBe(true);
      }
    }
  });
});
