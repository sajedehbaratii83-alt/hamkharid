"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";
import { nextTheme, parseTheme, themeCookie, type Theme } from "@/lib/theme";

function readTheme(): Theme {
  const root = document.documentElement;
  return root.classList.contains("dark") ? "dark" : root.classList.contains("light") ? "light" : "system";
}

/** Cycles system -> light -> dark. Applies the class immediately and remembers the choice in a cookie. */
export function ThemeToggle({ withLabel = false, className }: { withLabel?: boolean; className?: string }) {
  const [theme, setTheme] = useState<Theme>("system");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTheme(parseTheme(readTheme()));
    setMounted(true);
  }, []);

  function onClick() {
    const next = nextTheme(theme);
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    if (next !== "system") root.classList.add(next);
    document.cookie = themeCookie(next);
    setTheme(next);
  }

  // What the page looks like right now (for the icon), including "follow the device".
  const showsDark =
    theme === "dark" || (theme === "system" && mounted && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const label = fa.theme.labels[theme];

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={`${fa.theme.toggle}: ${label}`}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line px-3 text-ink transition-colors hover:bg-brand-50",
        className,
      )}
    >
      {showsDark ? <Moon className="size-5" aria-hidden="true" /> : <Sun className="size-5" aria-hidden="true" />}
      {withLabel && <span className="text-sm font-medium">{label}</span>}
    </button>
  );
}
