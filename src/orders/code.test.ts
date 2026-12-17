import { describe, expect, it } from "vitest";
import { generatePublicCode, isPublicCode } from "./code";

describe("order public code", () => {
  it("has the expected format and is unpredictable", () => {
    const codes = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const code = generatePublicCode();
      expect(isPublicCode(code)).toBe(true);
      codes.add(code);
    }
    expect(codes.size).toBe(500);
  });

  it("rejects malformed codes", () => {
    for (const bad of ["", "HK-1234", "hk-7F3Q9ZKD", "HK-7F3Q9ZKI", "XX-7F3Q9ZKD", "HK-7F3Q9ZKD1"]) expect(isPublicCode(bad)).toBe(false);
  });
});
