"use client";

import type { EventName } from "@/domain/events";

/** Fire-and-forget analytics ping. Never throws and never blocks the page. */
export function track(event: { name: EventName; entityType?: "group_purchase" | "request"; entityId?: string; channel?: string }): void {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => undefined);
  } catch {
    // analytics must never break the UI
  }
}
