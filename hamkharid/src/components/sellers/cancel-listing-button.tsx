"use client";

import { useActionState } from "react";
import { cancelListingAction } from "@/sellers/actions";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

export function CancelListingButton({ groupBuyId }: { groupBuyId: string }) {
  const [state, action, pending] = useActionState(cancelListingAction, initialActionState);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        // Irreversible: ask first. (The server re-checks every rule regardless.)
        if (!window.confirm(fa.listings.cancelConfirm)) event.preventDefault();
      }}
      className="space-y-2"
    >
      <input type="hidden" name="groupBuyId" value={groupBuyId} />
      <FormMessage state={state} />
      <Button type="submit" variant="outline" size="sm" loading={pending}>
        {fa.listings.cancel}
      </Button>
    </form>
  );
}
