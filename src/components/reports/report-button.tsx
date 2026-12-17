"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Flag } from "lucide-react";
import { reportItemAction } from "@/reports/actions";
import { REPORT_REASONS } from "@/domain/moderation";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.report;

/** "Report this item" with a small inline form. Anonymous visitors are sent to login instead. */
export function ReportButton({
  entityType,
  entityId,
  loggedIn,
  returnTo,
}: {
  entityType: "group_purchase" | "request";
  entityId: string;
  loggedIn: boolean;
  returnTo: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reportItemAction, initialActionState);

  if (!loggedIn) {
    return (
      <Link href={`${routes.login}?next=${encodeURIComponent(returnTo)}`} className="inline-flex items-center gap-1.5 text-sm text-muted underline">
        <Flag className="size-4" aria-hidden="true" />
        {t.loginNeeded}
      </Link>
    );
  }

  return (
    <div className="space-y-3">
      {!open && !state.ok && (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted underline">
          <Flag className="size-4" aria-hidden="true" />
          {t.button}
        </button>
      )}
      {open && !state.ok && (
        <form action={action} className="space-y-3 rounded-card border border-line bg-surface p-4" noValidate>
          <h3 className="font-bold">{t.title}</h3>
          <input type="hidden" name="entityType" value={entityType} />
          <input type="hidden" name="entityId" value={entityId} />
          <FormMessage state={state} />
          <SelectField
            name="reason"
            label={t.reason}
            defaultValue="wrong_info"
            options={REPORT_REASONS.map((r) => ({ value: r, label: t.reasons[r] }))}
            required
          />
          <TextareaField name="details" label={t.details} maxLength={1000} optional />
          <div className="flex gap-2">
            <Button type="submit" size="sm" loading={pending}>
              {t.submit}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t.cancel}
            </Button>
          </div>
        </form>
      )}
      {state.ok && <FormMessage state={state} />}
    </div>
  );
}
