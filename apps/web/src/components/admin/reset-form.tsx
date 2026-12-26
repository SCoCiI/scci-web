"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { errorKey, postJson } from "@/lib/admin/api";
import { Alert, FormTitle, PasswordField, SubmitButton } from "./form";

/** Set a new password from the emailed link (PRD-0004 §7). */
export function ResetForm({ token }: { token: string }) {
  const t = useTranslations();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : t("reset.invalid"));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Obvious problems are caught here, so they do not use up the server-side attempt limit.
    if ([...password].length < 12) return setError(t("errors.PASSWORD_TOO_SHORT"));
    if (password !== confirm) return setError(t("password.mismatch"));
    setBusy(true);
    setError(null);
    const res = await postJson("/api/auth/reset-password", { token, newPassword: password });
    setBusy(false);
    if (res.ok) return setDone(true);
    setError(res.code === "INVALID_TOKEN" ? t("reset.invalid") : t(`errors.${errorKey(res.code)}`));
  };

  return (
    <div className="space-y-5">
      <FormTitle>{t("reset.title")}</FormTitle>
      {done ? (
        <Alert tone="success">{t("reset.done")}</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          {error && <Alert>{error}</Alert>}
          <PasswordField
            label={t("reset.password")}
            name="new-password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            hint={t("password.rules")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PasswordField
            label={t("reset.confirm")}
            name="confirm-password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <SubmitButton busy={busy} disabled={!token || !password || !confirm}>
            {t("reset.submit")}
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
