"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { CITIES } from "@/domain/cities";
import { routes } from "@/lib/routes";
import { fa } from "@/messages/fa";
import { formatIranMobile, normalizeIranMobile } from "@/lib/phone";
import { toPersianDigits } from "@/lib/persian";
import { requestOtpAction, verifyOtpAction } from "@/auth/actions";
import { initialLoginState } from "@/auth/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/fields";

/** Two-step phone login: 1) phone -> SMS code, 2) enter code. Same flow for sign-in and sign-up. */
export function LoginForm({ next, mode = "login" }: { next: string; mode?: "login" | "register" | "reset" }) {
  const [showPassword, setShowPassword] = useState(false);
  const [fields, setFields] = useState({ name: "", city: "", password: "" });
  const set = (key: keyof typeof fields) => (event: { target: { value: string } }) =>
    setFields((old) => ({ ...old, [key]: event.target.value }));
  const hidden = (
    <>
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="name" value={fields.name} />
      <input type="hidden" name="city" value={fields.city} />
      <input type="hidden" name="password" value={fields.password} />
    </>
  );
  const [reqState, requestAction, requesting] = useActionState(requestOtpAction, initialLoginState);
  const [verState, verifyAction, verifying] = useActionState(verifyOtpAction, initialLoginState);
  const [editingPhone, setEditingPhone] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // A new "send" result: leave edit mode and restart the resend countdown.
  useEffect(() => {
    setEditingPhone(false);
    setSecondsLeft(reqState.resendAfterSec ?? 0);
  }, [reqState]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  const showCodeStep = reqState.step === "code" && !editingPhone;
  const phoneE164 = normalizeIranMobile(reqState.phone);
  const phoneShown = phoneE164 ? formatIranMobile(phoneE164) : reqState.phone;

  if (!showCodeStep) {
    return (
      <Card>
        <form action={requestAction} className="space-y-5" noValidate>
          <TextField
            name="phone"
            label={fa.auth.phoneLabel}
            hint={fa.auth.phoneHint}
            error={reqState.step === "phone" ? reqState.error : undefined}
            defaultValue={reqState.phone}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            dir="ltr"
            className="text-start"
            required
          />
          <input type="hidden" name="mode" value={mode} />
          {mode === "register" && (
            <>
              <TextField name="name" label="نام و نام خانوادگی" value={fields.name} onChange={set("name")} maxLength={60} required />
              <SelectField name="city" label="شهر" placeholder="انتخاب شهر" value={fields.city} onChange={set("city")}
                options={CITIES.map((c) => ({ value: c, label: c }))} required />
            </>
          )}
          <TextField name="password" type={showPassword ? "text" : "password"} label={mode === "reset" ? "رمز عبور جدید" : "رمز عبور"} hint="حداقل ۸ کاراکتر" value={fields.password}
            onChange={set("password")} autoComplete={mode !== "login" ? "new-password" : "current-password"} dir="ltr" required />
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="size-4" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />
            نمایش رمز عبور
          </label>
          {mode === "login" && (
            <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-bold text-brand-700 underline">
              رمز عبور را فراموش کرده‌اید؟
            </Link>
          )}
          <Button type="submit" size="lg" fullWidth loading={requesting}>
            {fa.auth.sendCode}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm">
          <Link href={mode === "login" ? routes.register : routes.login} className="font-bold text-brand-700 underline">
            {mode === "login" ? "حساب ندارید؟ ثبت‌نام کنید" : "حساب دارید؟ وارد شوید"}
          </Link>
        </p>
      </Card>
    );
  }

  return (
    <Card className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-brand-900">{fa.auth.codeTitle}</h2>
        <p className="text-muted">
          {fa.auth.codeSentBefore} <bdi dir="ltr">{phoneShown}</bdi> {fa.auth.codeSentAfter}{" "}
          <button
            type="button"
            onClick={() => setEditingPhone(true)}
            className="font-bold text-brand-700 underline underline-offset-4"
          >
            {fa.auth.editPhone}
          </button>
        </p>
      </div>

      {reqState.devCode && (
        // Rendered ONLY when the server returned a dev code (mock SMS, never in production).
        <div className="rounded-control border border-dashed border-accent-600 bg-accent-50 p-4 text-accent-700" role="note">
          <p className="font-bold">{fa.auth.devPanelTitle}</p>
          <p>
            {fa.auth.devPanelText}{" "}
            <bdi dir="ltr" className="text-xl font-extrabold tracking-widest">
              {toPersianDigits(reqState.devCode)}
            </bdi>
          </p>
        </div>
      )}

      <form action={verifyAction} className="space-y-5" noValidate>
        <input type="hidden" name="phone" value={reqState.phone} />
        <input type="hidden" name="next" value={next} />
        {hidden}
        <TextField
          name="code"
          label={fa.auth.codeLabel}
          error={verState.error}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          dir="ltr"
          className="text-center text-xl tracking-[0.4em]"
          autoFocus
          required
        />
        <Button type="submit" size="lg" fullWidth loading={verifying}>
          {fa.auth.verify}
        </Button>
      </form>

      <form action={requestAction} className="space-y-2">
        <input type="hidden" name="phone" value={reqState.phone} />
        <input type="hidden" name="intent" value="resend" />
        {hidden}
        {reqState.error && (
          <p role="alert" className="text-sm font-medium text-danger-700">
            {reqState.error}
          </p>
        )}
        <Button type="submit" variant="ghost" fullWidth disabled={secondsLeft > 0} loading={requesting}>
          {secondsLeft > 0
            ? `${fa.auth.resendIn} ${toPersianDigits(secondsLeft)} ${fa.auth.seconds}`
            : fa.auth.resend}
        </Button>
      </form>
    </Card>
  );
}
