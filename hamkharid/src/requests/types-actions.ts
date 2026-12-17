import type { FieldErrors } from "../domain/request.schema";

/** Client-safe state returned by the request/offer server actions. */
export interface ActionState {
  ok?: boolean;
  message?: string;
  error?: string;
  /** Per-field error codes (mapped to Persian text in the UI). */
  errors?: FieldErrors;
  /** The submitted text values, so the form can be re-filled after an error. */
  values?: Record<string, string>;
}

export const initialActionState: ActionState = {};

/** Keep only short string values from a FormData (used to re-fill forms). */
export function collectValues(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string" && key.length <= 40 && !(key in values)) values[key] = value.slice(0, 1200);
  }
  return values;
}
