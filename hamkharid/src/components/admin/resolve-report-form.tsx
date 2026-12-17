"use client";

import { useActionState } from "react";
import { resolveReportAction } from "@/admin/actions";
import { removalSupported, type ReportEntity } from "@/domain/moderation";
import { fa } from "@/messages/fa";
import { initialActionState } from "@/requests/types-actions";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/fields";
import { FormMessage } from "@/components/ui/form-message";

const t = fa.admin.reports;

export function ResolveReportForm({ reportId, entityType }: { reportId: string; entityType: ReportEntity }) {
  const [state, action, pending] = useActionState(resolveReportAction, initialActionState);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.value === "remove" && !window.confirm(t.removeNote)) event.preventDefault();
      }}
      className="space-y-3"
      noValidate
    >
      <input type="hidden" name="reportId" value={reportId} />
      <FormMessage state={state} />
      <TextareaField name="note" label={t.note} maxLength={1000} optional />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="outcome" value="dismiss" variant="outline" size="sm" disabled={pending}>
          {t.dismiss}
        </Button>
        <Button type="submit" name="outcome" value="actioned" variant="outline" size="sm" disabled={pending}>
          {t.actioned}
        </Button>
        {removalSupported(entityType) && (
          <Button type="submit" name="outcome" value="remove" variant="accent" size="sm" disabled={pending}>
            {t.remove}
          </Button>
        )}
      </div>
    </form>
  );
}
