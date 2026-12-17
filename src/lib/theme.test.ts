import { describe, expect, it } from "vitest";
import { nextTheme, parseTheme, themeClass, themeCookie } from "./theme";

describe("theme", () => {
  it("accepts only the three known values (anything else follows the device)", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("purple")).toBe("system");
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme(null)).toBe("system");
    expect(parseTheme('"><script>')).toBe("system");
  });
  it("cycles through all three states and comes back", () => {
    let t = parseTheme(undefined);
    const seen = [t];
    for (let i = 0; i < 3; i++) { t = nextTheme(t); seen.push(t); }
    expect(seen).toEqual(["system", "light", "dark", "system"]);
  });
  it("only an explicit choice adds an <html> class", () => {
    expect(themeClass("system")).toBe("");
    expect(themeClass("dark")).toBe("dark");
    expect(themeClass("light")).toBe("light");
  });
  it("cookie lasts a year and is lax", () => {
    expect(themeCookie("dark")).toBe("theme=dark; path=/; max-age=31536000; samesite=lax");
  });
});
