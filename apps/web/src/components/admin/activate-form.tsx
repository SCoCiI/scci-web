"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { errorKey, getJson, postJson } from "@/lib/admin/api";
import { CodeStep } from "./code-step";
import { Alert, FormTitle, PasswordField, SubmitButton } from "./form";
import { Turnstile, turnstileEnabled, type TurnstileHandle } from "@/components/turnstile";

/**
 * Activation (PRD-0004 §5): set a password, then go straight to the emailed code.
 * The token comes from the invitation link (?token=…).
 */
export function ActivateForm({ token }: { token: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [invite, setInvite] = useState<{ name: string; email: string } | null | undefined>(
    token ? undefined : null,
  );
  const [step, setStep] = useState<"password" | "code">("password");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [captcha, setCaptcha] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  useEffect(() => {
    if (!token) return;
    void getJson<{ name: string; email: string }>(`/api/auth/activate/${encodeURIComponent(token)}`).then(
      (res) => setInvite(res.ok ? res.data : null),
    );
  }, [token]);

  if (invite === undefined) return <p className="text-sm text-neutral-500">{t("common.loading")}</p>;
  if (invite === null)
    return (
      <div className="space-y-5">
        <FormTitle>{t("activate.title")}</FormTitle>
        <Alert>{t("activate.invalid")}</Alert>
      </div>
    );
  if (step === "code") return <CodeStep onRestart={() => router.replace("/login")} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Obvious problems are caught here, so they do not use up the server-side attempt limit.
    if ([...password].length < 12) return setError(t("errors.PASSWORD_TOO_SHORT"));
    if (password !== confirm) return setError(t("password.mismatch"));
    setBusy(true);
    setError(null);
    const res = await postJson<{ twoFactorRedirect?: boolean }>("/api/auth/activate", {
      token,
      password,
      turnstileToken: captcha,
    });
    turnstile.current?.reset();
    setBusy(false);
    if (res.ok) {
      setStep("code");
      return;
    }
    setError(t(`errors.${errorKey(res.code)}`));
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormTitle intro={t("activate.intro", { name: invite.name, email: invite.email })}>
        {t("activate.title")}
      </FormTitle>
      {error && <Alert>{error}</Alert>}
      {/* Lets password managers save the right username. */}
      <input type="email" name="username" autoComplete="username" value={invite.email} readOnly hidden />
      <PasswordField
        label={t("activate.password")}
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
        label={t("activate.confirm")}
        name="confirm-password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      <Turnstile ref={turnstile} onToken={setCaptcha} language={locale} />
      <SubmitButton busy={busy} disabled={!password || !confirm || (turnstileEnabled && !captcha)}>
        {t("activate.submit")}
      </SubmitButton>
    </form>
  );
}
