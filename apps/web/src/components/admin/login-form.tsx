"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { errorKey, postJson } from "@/lib/admin/api";
import { CodeStep } from "./code-step";
import { Alert, Field, FormTitle, PasswordField, SubmitButton } from "./form";
import { Turnstile, turnstileEnabled, type TurnstileHandle } from "@/components/turnstile";

/** Sign-in: email + password (+ Turnstile), then the emailed code (PRD-0004 §6). */
export function LoginForm() {
  const t = useTranslations();
  const locale = useLocale();
  const [step, setStep] = useState<"password" | "code">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  if (step === "code") return <CodeStep onRestart={() => setStep("password")} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson<{ twoFactorRedirect?: boolean }>(
      "/api/auth/sign-in/email",
      { email: email.trim(), password },
      { captchaToken: captcha },
    );
    turnstile.current?.reset();
    setBusy(false);
    if (res.ok && res.data.twoFactorRedirect) {
      setPassword("");
      setStep("code");
      return;
    }
    const code = res.ok ? "generic" : res.code;
    setError(
      t(
        `errors.${errorKey(code === "MISSING_RESPONSE" || code === "VERIFICATION_FAILED" ? "CAPTCHA_FAILED" : code)}`,
      ),
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormTitle>{t("login.title")}</FormTitle>
      {error && <Alert>{error}</Alert>}
      <Field
        label={t("login.email")}
        name="email"
        type="email"
        autoComplete="username"
        required
        autoFocus
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField
        label={t("login.password")}
        name="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Turnstile ref={turnstile} onToken={setCaptcha} language={locale} />
      <SubmitButton busy={busy} disabled={!email || !password || (turnstileEnabled && !captcha)}>
        {t("login.submit")}
      </SubmitButton>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">
          {t("login.forgot")}
        </Link>
      </p>
    </form>
  );
}
