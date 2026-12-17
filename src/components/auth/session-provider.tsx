"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export type SessionState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "authenticated"; displayName: string | null; unread: number; seller: boolean; staff: boolean };

const SessionContext = createContext<SessionState>({ status: "loading" });

/**
 * Asks the server "am I logged in?" after each navigation. Keeping this on the client
 * means public pages can stay cacheable while the header still reflects login state.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<SessionState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data: { authenticated?: boolean; displayName?: string | null; unread?: number; seller?: boolean; staff?: boolean }) =>
        setState(
          data.authenticated
            ? { status: "authenticated", displayName: data.displayName ?? null, unread: Number.isFinite(data.unread) ? Number(data.unread) : 0, seller: data.seller === true, staff: data.staff === true }
            : { status: "anonymous" },
        ),
      )
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState({ status: "anonymous" });
      });
    return () => controller.abort();
  }, [pathname]);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSessionState(): SessionState {
  return useContext(SessionContext);
}
