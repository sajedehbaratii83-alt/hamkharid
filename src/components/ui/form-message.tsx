import type { ActionState } from "@/requests/types-actions";

/** The error / success banner shared by the Phase 6 forms. */
export function FormMessage({ state }: { state: ActionState }) {
  return (
    <>
      {state.error && (
        <p role="alert" className="rounded-control bg-danger-50 p-3 font-medium text-danger-700">
          {state.error}
        </p>
      )}
      {state.ok && state.message && (
        <p role="status" className="rounded-control bg-brand-100 p-3 font-medium text-brand-700">
          {state.message}
        </p>
      )}
    </>
  );
}
