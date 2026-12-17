"use client";

import { useEffect } from "react";
import { track } from "@/lib/track";

/** Counts one page view per mount (invisible). */
export function TrackView({ name, entityType, entityId }: { name: "view_group_buy" | "view_request"; entityType: "group_purchase" | "request"; entityId: string }) {
  useEffect(() => {
    track({ name, entityType, entityId });
  }, [name, entityType, entityId]);
  return null;
}
