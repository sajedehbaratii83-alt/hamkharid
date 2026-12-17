"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { toPersianDigits } from "@/lib/persian";
import { fa } from "@/messages/fa";
import type { MediaItem } from "@/marketplace/types";
import { ProductImage } from "./product-image";

export function Gallery({ media, categorySlug }: { media: MediaItem[]; categorySlug: string }) {
  const [index, setIndex] = useState(0);
  const current = media[index];

  return (
    <section aria-label={fa.market.detail.gallery} className="space-y-3">
      <ProductImage
        url={current?.url ?? null}
        alt={current?.alt ?? null}
        categorySlug={categorySlug}
        width={current?.width ?? 800}
        height={current?.height ?? 600}
        priority
        className="aspect-[4/3] w-full rounded-card border border-line bg-surface p-4"
      />
      {media.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {media.map((item, i) => (
            <li key={item.url}>
              <button
                type="button"
                aria-label={`${fa.market.detail.showImage} ${toPersianDigits(i + 1)}`}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className={cn(
                  "size-16 overflow-hidden rounded-control border bg-surface p-1",
                  i === index ? "border-brand-700 ring-2 ring-brand-700" : "border-line",
                )}
              >
                <ProductImage url={item.url} alt="" categorySlug={categorySlug} width={64} height={64} className="size-full" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
