"use client";

import { useActionState } from "react";
import { reviewSellerAction } from "@/admin/actions";
import type { ReviewAction } from "@/domain/seller-review";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.admin.sellers;
const LABELS: Record<ReviewAction, string> = { approve: t.approve, reject: t.reject, suspend: t.suspend, reinstate: t.reinstate };

/** One form, several submit buttons: the clicked button's value is the action. The server decides what is allowed. */
export function ReviewSellerForm({ sellerId, actions }: { sellerId: string; actions: ReviewAction[] }) {
  const [state, action, pending] = useActionState(reviewSellerAction, initialActionState);
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="sellerId" value={sellerId} />
      <FormMessage state={state} />
      <TextareaField name="note" label={t.note} hint={t.noteHint} maxLength={1000} optional />
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button key={a} type="submit" name="action" value={a} variant={a === "approve" || a === "reinstate" ? "primary" : "outline"} size="sm" disabled={pending}>
            {LABELS[a]}
          </Button>
        ))}
      </div>
    </form>
  );
}
