/** Light / dark / follow-the-device preference. Pure (no DOM), so it is unit-tested. Stored in the `theme` cookie. */
export type Theme = "light" | "dark" | "system";
export const THEME_COOKIE = "theme";
export const THEME_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function parseTheme(value: string | null | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

/** The class for <html>. "system" adds nothing: CSS then follows prefers-color-scheme. */
export function themeClass(theme: Theme): string {
  return theme === "system" ? "" : theme;
}

/** Cycle: follow device -> light -> dark -> follow device. */
export function nextTheme(theme: Theme): Theme {
  return theme === "system" ? "light" : theme === "light" ? "dark" : "system";
}

export function themeCookie(theme: Theme): string {
  return `${THEME_COOKIE}=${theme}; path=/; max-age=${THEME_MAX_AGE_SECONDS}; samesite=lax`;
}
