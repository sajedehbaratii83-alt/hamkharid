import { describe, expect, it } from "vitest";
import { buildShareText, cleanShareTitle, isShareableUrl, smsHref } from "./share";

describe("share text", () => {
  const base = { title: "[نمونه] کتری برقی استیل", unitPriceToman: 1_650_000, url: "https://hamkharid.example/group-buys/abc" };
  it("drops the demo prefix and includes price, remaining count and link", () => {
    const t = buildShareText({ ...base, remaining: 6 });
    expect(t).toContain("«کتری برقی استیل»");
    expect(t).not.toContain("[نمونه]");
    expect(t).toContain("۶ عدد دیگر");
    expect(t).toContain(base.url);
  });
  it("says so when the group is already complete", () => {
    expect(buildShareText({ ...base, remaining: 0 })).toContain("گروه تکمیل شده");
  });
  it("keeps normal brackets that are not a demo tag", () => {
    expect(cleanShareTitle("کفش (مدل جدید)")).toBe("کفش (مدل جدید)");
    expect(cleanShareTitle("[x] a")).toBe("a");
  });
  it("accepts only http(s) links", () => {
    expect(isShareableUrl("https://a.com/x")).toBe(true);
    expect(isShareableUrl("http://localhost:3000/x")).toBe(true);
    expect(isShareableUrl("javascript:alert(1)")).toBe(false);
    expect(isShareableUrl("data:text/html,x")).toBe(false);
    expect(isShareableUrl("not a url")).toBe(false);
  });
  it("sms link encodes the text", () => {
    expect(smsHref("a b\nc")).toBe("sms:?&body=a%20b%0Ac");
  });
});
