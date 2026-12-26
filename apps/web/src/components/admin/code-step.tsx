"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { errorKey, postJson } from "@/lib/admin/api";
import { Alert, Field, FormTitle, SubmitButton } from "./form";

const RESEND_SECONDS = 60;

/**
 * Second sign-in step (PRD-0004 §6): sends the email code on arrival, then verifies it.
 * Used after the password step and right after activation.
 */
export function CodeStep({ onRestart }: { onRestart: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const sentOnce = useRef(false);

  const send = async (isResend: boolean) => {
    setError(null);
    const res = await postJson("/api/auth/two-factor/send-otp", {});
    if (res.ok) {
      setWait(RESEND_SECONDS);
      if (isResend) setNotice(t("login.codeSent"));
    } else {
      setError(t(`errors.${errorKey(res.code)}`));
      if (res.retryAfter) setWait(res.retryAfter);
    }
  };

  useEffect(() => {
    if (sentOnce.current) return; // React strict mode runs effects twice in development
    sentOnce.current = true;
    void send(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await postJson("/api/auth/two-factor/verify-otp", { code: code.trim() });
    if (res.ok) {
      router.replace("/");
      router.refresh();
      return;
    }
    setBusy(false);
    setError(t(`errors.${errorKey(res.code)}`));
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormTitle intro={t("login.codeHint")}>{t("login.codeTitle")}</FormTitle>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <Field
        label={t("login.code")}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        className="block min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-center font-mono text-2xl tracking-[0.5em] text-neutral-900 focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-brand-500"
      />
      <SubmitButton busy={busy} disabled={code.length !== 6}>
        {t("login.verify")}
      </SubmitButton>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={() => void send(true)}
          disabled={wait > 0}
          className="font-medium text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-neutral-400 disabled:no-underline"
        >
          {wait > 0 ? t("login.resendIn", { seconds: wait }) : t("login.resend")}
        </button>
        <button type="button" onClick={onRestart} className="text-neutral-500 hover:text-brand-700">
          {t("login.restart")}
        </button>
      </div>
    </form>
  );
}
