/**
 * Validate a post-login redirect target ("?next=").
 * Only same-site relative paths are allowed (prevents open redirects).
 * Returns the safe path, or null when the input must be ignored.
 */
export function safeRedirectPath(input: string | null | undefined): string | null {
  if (typeof input !== "string" || input.length === 0 || input.length > 512) return null;
  if (!input.startsWith("/") || input.startsWith("//")) return null;
  // Backslashes and control characters (tab/newline) are normalized by browsers into "//".
  if (/[\\\u0000-\u001f\u007f]/.test(input)) return null;

  let url: URL;
  try {
    url = new URL(input, "http://placeholder.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://placeholder.invalid") return null;

  const path = `${url.pathname}${url.search}`;
  // Never bounce back into the login flow or into API endpoints.
  if (/^\/(login|register|api)(\/|\?|$)/.test(path)) return null;
  return path;
}
