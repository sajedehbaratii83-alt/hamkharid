"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { fa } from "@/messages/fa";
import { formatRemaining } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { getClientIp } from "./ip";
import { safeRedirectPath } from "./redirect";
import { getAuthService } from "./server";
import type { VerifyOtpResult } from "./service";
import { getCurrentSession, SESSION_COOKIE_NAME, sessionCookieOptions } from "./session";
import type { LoginFormState } from "./types";

const e = fa.auth.errors;

function withRetry(message: string, retryAfterSec?: number): string {
  if (!retryAfterSec) return message;
  return `${message} ${e.retryPrefix} ${formatRemaining(retryAfterSec * 1000)} ${e.retrySuffix}`;
}

function logFailure(where: string, error: unknown) {
  // Log only the error type: never inputs (phone/code) or tokens.
  console.error(`[auth] ${where} failed:`, error instanceof Error ? error.name : "unknown");
}

/** Step 1: send the code. */
export async function requestOtpAction(_prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const phone = String(formData.get("phone") ?? "").slice(0, 40);
  const resend = formData.get("intent") === "resend";
  const errorStep = resend ? "code" : "phone";

  try {
    const result = await getAuthService().requestOtp({ phone, ip: getClientIp(await headers()) });
    if (result.ok) {
      return { step: "code", phone, devCode: result.devCode, resendAfterSec: result.resendAfterSec };
    }
    switch (result.code) {
      case "invalid_phone":
        return { step: "phone", phone, error: e.invalidPhone };
      case "cooldown":
        return { step: errorStep, phone, error: e.cooldown, resendAfterSec: result.retryAfterSec };
      case "rate_limited":
        return { step: errorStep, phone, error: withRetry(e.rateLimited, result.retryAfterSec) };
      default:
        return { step: errorStep, phone, error: e.sendFailed };
    }
  } catch (error) {
    logFailure("requestOtp", error);
    return { step: errorStep, phone, error: e.unavailable };
  }
}

/** Step 2: verify the code, start a session, redirect. */
export async function verifyOtpAction(_prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const phone = String(formData.get("phone") ?? "").slice(0, 40);
  const code = String(formData.get("code") ?? "").slice(0, 20);
  const next = safeRedirectPath(String(formData.get("next") ?? ""));
  const h = await headers();
  const jar = await cookies();

  let result: VerifyOtpResult;
  try {
    result = await getAuthService().verifyOtp({
      phone,
      code,
      ip: getClientIp(h),
      userAgent: h.get("user-agent"),
      existingSessionToken: jar.get(SESSION_COOKIE_NAME)?.value ?? null,
    });
  } catch (error) {
    logFailure("verifyOtp", error);
    return { step: "code", phone, error: e.unavailable };
  }

  if (!result.ok) {
    const message =
      result.code === "invalid_phone"
        ? e.invalidPhone
        : result.code === "too_many_attempts"
          ? e.tooManyAttempts
          : result.code === "rate_limited"
            ? withRetry(e.rateLimited, result.retryAfterSec)
            : result.code === "account_unavailable"
              ? e.accountUnavailable
              : e.invalidCode;
    return { step: "code", phone, error: message };
  }

  jar.set(SESSION_COOKIE_NAME, result.token, sessionCookieOptions(result.expiresAt));
  redirect(next ?? routes.account); // outside try/catch: redirect() works by throwing
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    try {
      await getAuthService().logout(token);
    } catch (error) {
      logFailure("logout", error);
    }
  }
  jar.delete(SESSION_COOKIE_NAME);
  redirect(routes.home);
}

export async function logoutAllAction(): Promise<void> {
  const session = await getCurrentSession();
  if (session) {
    try {
      await getAuthService().logoutAll(session.user.id);
    } catch (error) {
      logFailure("logoutAll", error);
    }
  }
  (await cookies()).delete(SESSION_COOKIE_NAME);
  redirect(routes.login);
}
