"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { errorKey, postJson } from "@/lib/admin/api";
import { Alert, Field, FormTitle, SubmitButton } from "./form";
import { Turnstile, turnstileEnabled, type TurnstileHandle } from "@/components/turnstile";

/** Request a reset link. The answer never reveals whether the email has an account (PRD-0004 §7). */
export function ForgotForm() {
  const t = useTranslations();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson(
      "/api/auth/request-password-reset",
      { email: email.trim() },
      { captchaToken: captcha },
    );
    turnstile.current?.reset();
    setBusy(false);
    if (res.ok) return setSent(true);
    const code =
      res.code === "MISSING_RESPONSE" || res.code === "VERIFICATION_FAILED" ? "CAPTCHA_FAILED" : res.code;
    setError(t(`errors.${errorKey(code)}`));
  };

  return (
    <div className="space-y-5">
      <FormTitle intro={sent ? undefined : t("forgot.intro")}>{t("forgot.title")}</FormTitle>
      {sent ? (
        <Alert tone="success">{t("forgot.sent")}</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          {error && <Alert>{error}</Alert>}
          <Field
            label={t("forgot.email")}
            name="email"
            type="email"
            autoComplete="username"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Turnstile ref={turnstile} onToken={setCaptcha} language={locale} />
          <SubmitButton busy={busy} disabled={!email || (turnstileEnabled && !captcha)}>
            {t("forgot.submit")}
          </SubmitButton>
        </form>
      )}
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          {t("common.backToLogin")}
        </Link>
      </p>
    </div>
  );
}
