"use client";

import { useState } from "react";
import { Check, Copy, MessageSquare, Share2 } from "lucide-react";
import { buildShareText, isShareableUrl, smsHref } from "@/lib/share";
import { track } from "@/lib/track";
import { fa } from "@/messages/fa";
import { Button } from "@/components/ui/button";

interface Props {
  groupBuyId: string;
  title: string;
  remaining: number;
  unitPriceToman: number;
}

/**
 * Channel-agnostic sharing: the system share sheet (any installed app), copy link, or SMS.
 * No dependency on one messenger, because availability of platforms changes.
 */
export function ShareButton({ groupBuyId, title, remaining, unitPriceToman }: Props) {
  const [copied, setCopied] = useState(false);
  const t = fa.share;

  const url = () => `${window.location.origin}/group-buys/${groupBuyId}`;
  const text = () => buildShareText({ title, remaining, unitPriceToman, url: url() });
  const base = { entityType: "group_purchase" as const, entityId: groupBuyId };

  async function onShare() {
    const link = url();
    if (!isShareableUrl(link)) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: t.shareTitle, text: text().replace(link, "").trim(), url: link });
        track({ name: "share_click", ...base, channel: "native" });
      } catch {
        // the person closed the sheet: not an error
      }
      return;
    }
    await onCopy();
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      track({ name: "copy_link_click", ...base, channel: "copy" });
    } catch {
      window.prompt(t.copyManually, text());
    }
  }

  return (
    <div className="space-y-2">
      <p className="font-bold">{t.title}</p>
      <p className="text-sm text-muted">{t.hint}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onShare}>
          <Share2 className="size-5" aria-hidden="true" />
          {t.share}
        </Button>
        <Button type="button" variant="outline" onClick={onCopy}>
          {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
          {copied ? t.copied : t.copy}
        </Button>
        <a
          href={typeof window === "undefined" ? "#" : smsHref(text())}
          onClick={() => track({ name: "share_click", ...base, channel: "sms" })}
          className="inline-flex min-h-12 items-center gap-2 rounded-control border border-line px-4 font-bold text-ink hover:bg-brand-50"
        >
          <MessageSquare className="size-5" aria-hidden="true" />
          {t.sms}
        </a>
      </div>
      <p role="status" className="sr-only">
        {copied ? t.copied : ""}
      </p>
    </div>
  );
}
