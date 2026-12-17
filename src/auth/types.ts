/** Shared (client-safe) types for the login form. */
export interface LoginFormState {
  step: "phone" | "code";
  /** What the user typed (kept so the field is not cleared after submit). */
  phone: string;
  error?: string;
  /** Development only (mock SMS). Never present in production. */
  devCode?: string;
  /** Seconds until a new code may be requested. */
  resendAfterSec?: number;
}

export const initialLoginState: LoginFormState = { step: "phone", phone: "" };
