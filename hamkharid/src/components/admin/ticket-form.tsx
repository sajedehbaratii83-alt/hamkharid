"use client";

import { useActionState } from "react";
import { updateTicketAction } from "@/admin/actions";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.admin.tickets;

export function TicketForm({ ticketId, status, note }: { ticketId: string; status: string; note: string | null }) {
  const [state, action, pending] = useActionState(updateTicketAction, initialActionState);
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="ticketId" value={ticketId} />
      <FormMessage state={state} />
      <SelectField
        name="status"
        label={t.status}
        defaultValue={status === "open" ? "in_progress" : status}
        options={(["in_progress", "resolved", "closed"] as const).map((s) => ({ value: s, label: fa.support.statuses[s] }))}
      />
      <TextareaField name="note" label={t.note} defaultValue={note ?? ""} maxLength={1000} optional />
      <Button type="submit" size="sm" loading={pending}>
        {t.update}
      </Button>
    </form>
  );
}
