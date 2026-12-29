"use client";

import { SUBSCRIPTION_LOCALES, type SubscriptionLocale } from "@scci/shared";
import { MailCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { Turnstile, turnstileEnabled, type TurnstileHandle } from "@/components/turnstile";

/** P8 subscription form (PRD-0007 §2.1). */
const LANGUAGE_NAMES: Record<SubscriptionLocale, string> = { "zh-Hans": "简体中文", en: "English" };

export function SubscribeForm({ defaultLocale }: { defaultLocale: SubscriptionLocale }) {
  const t = useTranslations("subscribe");
  const pageLocale = useLocale();
  const [email, setEmail] = useState("");
  const [locale, setLocale] = useState<SubscriptionLocale>(defaultLocale);
  const [consent, setConsent] = useState(false);
  const [captcha, setCaptcha] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  if (sentTo) {
    return (
      <div role="status" className="rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-8">
        <MailCheck className="size-10 text-brand-700" aria-hidden />
        <p className="mt-4 text-lg leading-relaxed text-neutral-800">
          {t.rich("sent", { email: sentTo, b: (chunks) => <strong className="break-all">{chunks}</strong> })}
        </p>
        <p className="mt-3 text-sm text-neutral-600">{t("spamHint")}</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        let res: Response | null = null;
        try {
          res = await fetch("/api/public/subscription/subscribe", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, locale, consent, captchaToken: captcha }),
          });
        } catch {
          // network error
        }
        setBusy(false);
        turnstile.current?.reset();
        if (res?.status === 202) return setSentTo(email.trim());
        const code = res
          ? ((await res.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code
          : undefined;
        setError(
          res?.status === 429
            ? t("errorRateLimited")
            : code === "CAPTCHA_FAILED"
              ? t("errorCaptcha")
              : t("errorGeneric"),
        );
      }}
    >
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-neutral-700">{t("email")}</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          dir="ltr"
          className="block min-h-12 w-full rounded-xl border border-neutral-300 px-4 text-base focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-brand-500"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-neutral-700">{t("language")}</span>
        <select
          value={locale}
          onChange={(e) => setLocale(e.target.value as SubscriptionLocale)}
          className="block min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base"
        >
          {SUBSCRIPTION_LOCALES.map((l) => (
            <option key={l} value={l} lang={l}>
              {LANGUAGE_NAMES[l]}
            </option>
          ))}
        </select>
        <span className="block text-xs text-neutral-500">{t("languageHint")}</span>
      </label>
      <label className="flex items-start gap-3">
        {/* As tall as one line of the text beside it, so the box is centred on the first line. */}
        <span className="flex h-[1lh] shrink-0 items-center text-[15px]">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="m-0 size-5 accent-brand-700"
          />
        </span>
        <span className="text-[15px] text-neutral-700">
          {t.rich("consent", {
            link: (chunks) => (
              <Link href="/privacy" className="text-brand-700 underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </span>
      </label>
      {turnstileEnabled && <Turnstile ref={turnstile} onToken={setCaptcha} language={pageLocale} />}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !consent || (turnstileEnabled && !captcha)}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-700 px-6 font-semibold text-white hover:bg-brand-900 disabled:opacity-60 sm:w-auto"
      >
        {busy ? t("submitting") : t("submit")}
      </button>
    </form>
  );
}
