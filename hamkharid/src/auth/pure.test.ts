import { describe, expect, it } from "vitest";
import { generateOtp, hashIdentifier, hashOtp, otpMatches } from "./otp";
import { generateSessionToken, hashSessionToken, isWellFormedToken } from "./tokens";
import { hasAnyRole, hasRole } from "./roles";
import { safeRedirectPath } from "./redirect";
import { getClientIp } from "./ip";
import { isAuthorizedCronRequest } from "./cron-auth";

const SECRET = "x".repeat(40);

describe("otp", () => {
  it("generates 6-digit numeric codes, not a constant", () => {
    const codes = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = generateOtp();
      expect(code).toMatch(/^\d{6}$/);
      codes.add(code);
    }
    expect(codes.size).toBeGreaterThan(100);
  });

  it("hash is deterministic, bound to challenge and phone, and not the plaintext", () => {
    const h = hashOtp(SECRET, "c1", "+989123456789", "123456");
    expect(h).toBe(hashOtp(SECRET, "c1", "+989123456789", "123456"));
    expect(h).not.toContain("123456");
    expect(h).toHaveLength(64);
    expect(h).not.toBe(hashOtp(SECRET, "c2", "+989123456789", "123456"));
    expect(h).not.toBe(hashOtp(SECRET, "c1", "+989123456780", "123456"));
    expect(h).not.toBe(hashOtp("y".repeat(40), "c1", "+989123456789", "123456"));
  });

  it("otpMatches accepts the right code and rejects others", () => {
    const h = hashOtp(SECRET, "c1", "+989123456789", "123456");
    expect(otpMatches(h, SECRET, "c1", "+989123456789", "123456")).toBe(true);
    expect(otpMatches(h, SECRET, "c1", "+989123456789", "123457")).toBe(false);
    expect(otpMatches("not-hex", SECRET, "c1", "+989123456789", "123456")).toBe(false);
  });

  it("identifier hashes are stable, typed and do not leak the value", () => {
    const a = hashIdentifier(SECRET, "ip", "1.2.3.4");
    expect(a).toBe(hashIdentifier(SECRET, "ip", "1.2.3.4"));
    expect(a).not.toContain("1.2.3.4");
    expect(a).not.toBe(hashIdentifier(SECRET, "phone", "1.2.3.4"));
  });
});

describe("session tokens", () => {
  it("are unique, well formed and hashed one-way", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(isWellFormedToken(a)).toBe(true);
    expect(hashSessionToken(a)).toHaveLength(64);
    expect(hashSessionToken(a)).not.toContain(a);
  });

  it("rejects malformed tokens", () => {
    expect(isWellFormedToken("")).toBe(false);
    expect(isWellFormedToken("short")).toBe(false);
    expect(isWellFormedToken("a".repeat(43) + "!")).toBe(false);
    expect(isWellFormedToken("'; DROP TABLE sessions;--" + "a".repeat(20))).toBe(false);
  });
});

describe("roles", () => {
  it("admin implies moderator/support but not seller or buyer", () => {
    expect(hasRole(["admin"], "moderator")).toBe(true);
    expect(hasRole(["admin"], "support")).toBe(true);
    expect(hasRole(["admin"], "seller")).toBe(false);
    expect(hasRole(["admin"], "buyer")).toBe(false);
  });

  it("super_admin implies admin", () => {
    expect(hasRole(["super_admin"], "admin")).toBe(true);
  });

  it("buyer and seller are not privileged", () => {
    expect(hasAnyRole(["buyer", "seller"], ["admin", "moderator", "support"])).toBe(false);
    expect(hasRole([], "buyer")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("allows normal same-site paths", () => {
    expect(safeRedirectPath("/account")).toBe("/account");
    expect(safeRedirectPath("/requests/new?x=1")).toBe("/requests/new?x=1");
  });

  it("blocks open-redirect tricks", () => {
    for (const bad of [
      "//evil.com",
      "https://evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "evil.com",
      "javascript:alert(1)",
      "",
      "/" + "a".repeat(600),
    ]) {
      expect(safeRedirectPath(bad)).toBeNull();
    }
    expect(safeRedirectPath(null)).toBeNull();
    expect(safeRedirectPath(undefined)).toBeNull();
  });

  it("never redirects back into login/register/api", () => {
    expect(safeRedirectPath("/login")).toBeNull();
    expect(safeRedirectPath("/login?next=/x")).toBeNull();
    expect(safeRedirectPath("/register")).toBeNull();
    expect(safeRedirectPath("/api/auth/session")).toBeNull();
    expect(safeRedirectPath("/loginfoo")).toBe("/loginfoo");
  });
});

describe("getClientIp", () => {
  const h = (map: Record<string, string>) => ({ get: (n: string) => map[n] ?? null });

  it("uses the first x-forwarded-for entry", () => {
    expect(getClientIp(h({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
  });

  it("falls back to x-real-ip, then unknown", () => {
    expect(getClientIp(h({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(getClientIp(h({}))).toBe("unknown");
  });

  it("ignores garbage values", () => {
    expect(getClientIp(h({ "x-forwarded-for": "not-an-ip" }))).toBe("unknown");
  });
});

describe("isAuthorizedCronRequest", () => {
  it("requires the exact bearer secret", () => {
    const secret = "s".repeat(24);
    expect(isAuthorizedCronRequest(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorizedCronRequest(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isAuthorizedCronRequest(secret, secret)).toBe(false);
    expect(isAuthorizedCronRequest(null, secret)).toBe(false);
  });

  it("fails closed when no secret is configured", () => {
    expect(isAuthorizedCronRequest("Bearer ", "")).toBe(false);
    expect(isAuthorizedCronRequest("Bearer undefined", undefined)).toBe(false);
  });
});
