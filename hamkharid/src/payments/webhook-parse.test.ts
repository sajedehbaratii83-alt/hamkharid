import { describe, expect, it } from "vitest";
import { parseWebhookBody } from "./test-provider";

const event = { eventId: "e1", paymentId: "11111111-1111-4111-8111-111111111111", providerRef: "r1", status: "succeeded", amountToman: 1000, currency: "IRT" };

describe("parseWebhookBody", () => {
  it("parses a valid event", () => {
    expect(parseWebhookBody(JSON.stringify(event))).toEqual(event);
  });

  it("rejects garbage, wrong types, unknown keys and missing fields", () => {
    expect(parseWebhookBody("not json")).toBeNull();
    expect(parseWebhookBody("null")).toBeNull();
    expect(parseWebhookBody(JSON.stringify({ ...event, amountToman: "1000" }))).toBeNull();
    expect(parseWebhookBody(JSON.stringify({ ...event, status: "refunded" }))).toBeNull();
    expect(parseWebhookBody(JSON.stringify({ ...event, paymentId: "x" }))).toBeNull();
    expect(parseWebhookBody(JSON.stringify({ ...event, extra: 1 }))).toBeNull();
    const { eventId: _omit, ...rest } = event;
    expect(parseWebhookBody(JSON.stringify(rest))).toBeNull();
  });
});
