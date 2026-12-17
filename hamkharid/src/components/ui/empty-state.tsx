import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Empty / error / not-found screens: say what happened and what to do next. */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <Icon className="size-8" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-extrabold text-brand-900">{title}</h1>
      {description && <p className="text-muted">{description}</p>}
      {action}
    </div>
  );
}
