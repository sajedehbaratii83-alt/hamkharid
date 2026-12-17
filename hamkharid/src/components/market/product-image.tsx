import { Dumbbell, Headphones, Package, Plug, Shirt, Smartphone, Sparkles, Utensils, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { fa } from "@/messages/fa";

const categoryIcons: Record<string, LucideIcon> = {
  digital: Smartphone,
  "home-kitchen": Utensils,
  "home-appliances": Plug,
  fashion: Shirt,
  "beauty-health": Sparkles,
  "sports-travel": Dumbbell,
  "audio-video": Headphones,
};

interface ProductImageProps {
  url: string | null;
  alt: string | null;
  categorySlug: string;
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
}

/** Product photo, or a neutral placeholder when the seller has not uploaded one. */
export function ProductImage({ url, alt, categorySlug, className, width = 640, height = 480, priority = false }: ProductImageProps) {
  if (!url) {
    const Icon = categoryIcons[categorySlug] ?? Package;
    return (
      <div
        role="img"
        aria-label={fa.market.card.noImage}
        className={cn("flex items-center justify-center bg-brand-50 text-brand-600", className)}
      >
        <Icon className="size-16" aria-hidden="true" />
      </div>
    );
  }
  return (
    // Plain <img>: seller image hosts are not known at build time (next/image needs an allow-list).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt ?? ""}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn("object-contain", className)}
    />
  );
}
