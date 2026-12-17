/** Product analytics events (privacy-minded: no IP, no phone, no free text). Pure validation. */
export const EVENT_NAMES = ["view_group_buy", "view_request", "share_click", "copy_link_click", "join_click", "search_used"] as const;
export type EventName = (typeof EVENT_NAMES)[number];
export const EVENT_ENTITIES = ["group_purchase", "request"] as const;
export type EventEntity = (typeof EVENT_ENTITIES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANNELS = ["native", "copy", "sms", "telegram", "whatsapp"] as const;

export interface ValidEvent {
  name: EventName;
  entityType: EventEntity | null;
  entityId: string | null;
  channel: (typeof CHANNELS)[number] | null;
}

/** Accepts only known names, a uuid entity id and a known channel. Everything else is rejected, never stored. */
export function parseEvent(input: unknown): ValidEvent | null {
  if (typeof input !== "object" || input === null) return null;
  const o = input as Record<string, unknown>;
  if (typeof o.name !== "string" || !(EVENT_NAMES as readonly string[]).includes(o.name)) return null;
  const name = o.name as EventName;

  let entityType: EventEntity | null = null;
  let entityId: string | null = null;
  if (o.entityType !== undefined || o.entityId !== undefined) {
    if (typeof o.entityType !== "string" || !(EVENT_ENTITIES as readonly string[]).includes(o.entityType)) return null;
    if (typeof o.entityId !== "string" || !UUID.test(o.entityId)) return null;
    entityType = o.entityType as EventEntity;
    entityId = o.entityId.toLowerCase();
  }
  let channel: ValidEvent["channel"] = null;
  if (o.channel !== undefined) {
    if (typeof o.channel !== "string" || !(CHANNELS as readonly string[]).includes(o.channel)) return null;
    channel = o.channel as ValidEvent["channel"];
  }
  return { name, entityType, entityId, channel };
}
