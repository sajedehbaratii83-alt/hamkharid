import { describe, expect, it } from "vitest";
import { parseEvent } from "./events";

const id = "123e4567-e89b-12d3-a456-426614174000";
describe("parseEvent", () => {
  it("accepts a known event with an entity", () => {
    expect(parseEvent({ name: "share_click", entityType: "group_purchase", entityId: id, channel: "native" })).toEqual({
      name: "share_click", entityType: "group_purchase", entityId: id, channel: "native",
    });
  });
  it("accepts an event without entity", () => {
    expect(parseEvent({ name: "search_used" })).toEqual({ name: "search_used", entityType: null, entityId: null, channel: null });
  });
  it("rejects unknown names, bad ids, half-given entities, unknown channels and non-objects", () => {
    for (const bad of [
      null, "x", 5, [], {}, { name: "drop_table" }, { name: "share_click", entityType: "user", entityId: id },
      { name: "share_click", entityType: "group_purchase", entityId: "1; DROP" }, { name: "share_click", entityType: "group_purchase" },
      { name: "share_click", entityId: id }, { name: "share_click", channel: "carrier-pigeon" },
    ]) expect(parseEvent(bad)).toBeNull();
  });
  it("ignores extra fields (nothing else is stored)", () => {
    const r = parseEvent({ name: "search_used", phone: "0912", text: "secret" });
    expect(r).toEqual({ name: "search_used", entityType: null, entityId: null, channel: null });
  });
});
