"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { fa } from "@/messages/fa";
import { formatRemaining } from "@/lib/persian";
import { routes } from "@/lib/routes";
import { getDb } from "@/db/client";
import { normalizeIranMobile } from "@/lib/phone";
import { getClientIp } from "./ip";
import { completeRegistration, findPasswordHash, isProtectedPhone, passwordMatches, resetPassword } from "./password";
import { createPgRateLimiter } from "./pg-store";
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

/** Returns an error message, or null when a code may be sent. */
async function checkAccount(formData: FormData, rawPhone: string, ip: string): Promise<string | null> {
  const phone = normalizeIranMobile(rawPhone);
  if (!phone) return e.invalidPhone;
  const register = formData.get("mode") === "register";
  const password = String(formData.get("password") ?? "").slice(0, 100);
  if (password.length < 8) return "رمز عبور باید حداقل ۸ کاراکتر باشد.";
  if (register) {
    const name = String(formData.get("name") ?? "").trim();
    if (name.length < 3 || !formData.get("city")) return "نام و شهر خود را کامل وارد کنید.";
  }
  const limiter = createPgRateLimiter(getDb());
  // A shared network (a classroom, CI) has one IP, so its limit is higher than the per-phone one.
  for (const [key, limit] of [[`pwd:phone:${phone}`, 10], [`pwd:ip:${ip}`, 100]] as const) {
    const hit = await limiter.hit(key, { limit, windowSec: 900 }, new Date());
    if (!hit.allowed) return withRetry(e.rateLimited, hit.retryAfterSec);
  }
  const stored = await findPasswordHash(phone);
  if (register) return stored ? "این شماره قبلاً ثبت‌نام کرده است. وارد شوید." : null;
  if (!stored) return "حسابی با این شماره نیست. اول ثبت‌نام کنید.";
  if (formData.get("mode") === "reset") {
    return isProtectedPhone(phone) ? "رمز حساب‌های آزمایشی قابل تغییر نیست." : null;
  }
  return passwordMatches(password, stored) ? null : "رمز عبور نادرست است.";
}

/** Step 1: send the code. */
export async function requestOtpAction(_prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const phone = String(formData.get("phone") ?? "").slice(0, 40);
  const resend = formData.get("intent") === "resend";
  const errorStep = resend ? "code" : "phone";

  try {
    const ip = getClientIp(await headers());
    const problem = await checkAccount(formData, phone, ip);
    if (problem) return { step: errorStep, phone, error: problem };
    const result = await getAuthService().requestOtp({ phone, ip });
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

  const password = String(formData.get("password") ?? "").slice(0, 100);
  if (formData.get("mode") === "register" && password.length >= 8) {
    const name = String(formData.get("name") ?? "").trim().slice(0, 60);
    const city = String(formData.get("city") ?? "").slice(0, 60);
    try {
      await completeRegistration(result.user.id, name, city, password);
    } catch (error) {
      logFailure("register", error);
      return { step: "code", phone, error: e.unavailable };
    }
  }

  if (formData.get("mode") === "reset" && password.length >= 8 && !isProtectedPhone(result.user.phoneE164)) {
    try {
      await resetPassword(result.user.id, password);
      // Sign out every other device that used the old password.
      const current = await getAuthService().validateSession(result.token);
      await getAuthService().logoutAll(result.user.id, current?.sessionId);
    } catch (error) {
      logFailure("reset", error);
      return { step: "code", phone, error: e.unavailable };
    }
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
