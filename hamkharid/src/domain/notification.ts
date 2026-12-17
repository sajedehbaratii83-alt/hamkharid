/**
 * Notification kinds, template filling and link safety. Pure (no database, no React).
 * The Persian templates live in src/messages/fa.ts (`fa.notifications.kinds`).
 */
export const NOTIFICATION_KINDS = [
  "seller_submitted",
  "seller_verified",
  "seller_rejected",
  "seller_suspended",
  "seller_reinstated",
  "offer_received",
  "offer_selected",
  "offer_unselected",
  "order_processing",
  "order_shipped",
  "order_delivered",
  "order_cancelled",
  "ticket_updated",
  "content_removed",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationParams = Record<string, string | number>;

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

/**
 * Only internal paths may be stored as a link ("/account/orders/..."): no scheme, no "//host",
 * no backslash, no whitespace. This is what makes an open redirect through a notification impossible.
 * (The database has the same rule as a CHECK constraint.)
 */
export function isInternalPath(link: string): boolean {
  return /^\/[A-Za-z0-9][^\s\\]*$/.test(link) && link.length <= 300 && !link.includes("//");
}

const MAX_PARAM_LENGTH = 120;
const CONTROL = /[\u0000-\u001f\u007f]/g;

/** Keep only short plain values (strings are stripped of control characters and truncated). */
export function sanitizeParams(input: Record<string, unknown>): NotificationParams {
  const out: NotificationParams = {};
  for (const [key, value] of Object.entries(input)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,19}$/.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string") out[key] = value.replace(CONTROL, " ").trim().slice(0, MAX_PARAM_LENGTH);
  }
  return out;
}

/** Replace {name} placeholders. A missing value becomes an empty string (never "undefined"). */
export function fillTemplate(template: string, params: NotificationParams): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_m, name: string) => String(params[name] ?? ""));
}
