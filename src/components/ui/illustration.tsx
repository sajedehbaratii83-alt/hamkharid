import { cn } from "@/lib/cn";

/**
 * Decorative illustration from /public/illustrations. The edges fade out with a CSS mask so the picture
 * melts into the page background (the artwork has its own soft background). Purely decorative: no alt text.
 */
export function Illustration({
  name,
  className,
  priority = false,
}: {
  name: "hero-laptop" | "hero-cart-people" | "hero-megaphone-bag" | "hero-clipboard" | "seller-store";
  className?: string;
  priority?: boolean;
}) {
  // closest-side: the fade ends exactly at the picture edges, so no hard rectangle edge is left visible
  const mask = "radial-gradient(ellipse closest-side at 50% 50%, #000 66%, transparent 100%)";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/illustrations/${name}.webp`}
      alt=""
      aria-hidden="true"
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={cn("illustration pointer-events-none select-none", className)}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    />
  );
}
