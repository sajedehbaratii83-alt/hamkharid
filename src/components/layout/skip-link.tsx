import { fa } from "@/messages/fa";

/** First focusable element: lets keyboard users jump past the header. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only rounded-control bg-brand-700 px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50"
    >
      {fa.nav.skipToContent}
    </a>
  );
}
