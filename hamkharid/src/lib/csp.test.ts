import { describe, expect, it } from "vitest";
import { buildCsp, cspHeaderName, generateNonce, parseCspMode } from "./csp";

describe("buildCsp", () => {
  const nonce = "dGVzdG5vbmNlMTIzNDU2Nw==";
  it("allows scripts only from self + nonce, never inline or eval in production", () => {
    const csp = buildCsp({ nonce, isDev: false });
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("blocks framing, plugins and base-tag injection", () => {
    const csp = buildCsp({ nonce, isDev: false });
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "default-src 'self'"]) expect(csp).toContain(d);
  });
  it("does not restrict form-action (payment gateway redirect after a form POST)", () => {
    expect(buildCsp({ nonce, isDev: false })).not.toContain("form-action");
  });
  it("only allows images from self, data/blob and the blob store", () => {
    const img = buildCsp({ nonce, isDev: false }).split("; ").find((d) => d.startsWith("img-src"));
    expect(img).toBe("img-src 'self' data: blob: https://*.public.blob.vercel-storage.com");
  });
  it("development adds eval (React refresh) but no upgrade-insecure-requests", () => {
    const csp = buildCsp({ nonce, isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
  it("refuses a malformed nonce (header injection)", () => {
    expect(() => buildCsp({ nonce: "x'; script-src *", isDev: false })).toThrow();
    expect(() => buildCsp({ nonce: "short", isDev: false })).toThrow();
  });
});

describe("nonce and mode", () => {
  it("generates fresh url-safe-valid nonces", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(/^[A-Za-z0-9+/=]{16,}$/.test(a)).toBe(true);
  });
  it("defaults to report-only; enforce must be explicit", () => {
    expect(parseCspMode(undefined)).toBe("report-only");
    expect(parseCspMode("garbage")).toBe("report-only");
    expect(parseCspMode("enforce")).toBe("enforce");
    expect(parseCspMode("off")).toBe("off");
    expect(cspHeaderName("report-only")).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName("enforce")).toBe("Content-Security-Policy");
  });
});
