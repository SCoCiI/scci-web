"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ADMIN_LOCALES, type AdminLocale } from "@scci/shared";
import { errorKey, getJson, postJson, sendJson } from "@/lib/admin/api";
import { ADMIN_LOCALE_LABELS } from "@/lib/admin/locale";
import { Alert, Field, PasswordField, SubmitButton } from "./form";
import { Select } from "@/components/ui/select";
import { Badge, Card, PageHeader, secondaryButton } from "./ui";

/** A8 user settings (PRD-0004 §10). */

type Notice = { tone: "success" | "error"; text: string } | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold text-neutral-900">{title}</h2>
      {children}
    </Card>
  );
}

export function SettingsPage({ me }: { me: { name: string; email: string; locale: AdminLocale } }) {
  const t = useTranslations("settings");
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} />
      <ProfileForm me={me} />
      <PasswordForm />
      <EmailForm currentEmail={me.email} />
      <Devices />
    </div>
  );
}

function ProfileForm({ me }: { me: { name: string; locale: AdminLocale } }) {
  const t = useTranslations();
  const router = useRouter();
  const [name, setName] = useState(me.name);
  const [locale, setLocale] = useState<AdminLocale>(me.locale);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await sendJson("PATCH", "/api/admin/me", { name: name.trim(), locale });
    setBusy(false);
    setNotice(
      res.ok
        ? { tone: "success", text: t("common.saved") }
        : { tone: "error", text: t(`errors.${errorKey(res.code)}`) },
    );
    // Re-render the server parts (menu, language) with the new values.
    if (res.ok) router.refresh();
  };
  return (
    <Section title={t("settings.profile")}>
      <form onSubmit={submit} className="space-y-4 sm:max-w-md" noValidate>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <Field
          label={t("settings.name")}
          required
          maxLength={50}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          fullWidth
          label={t("settings.language")}
          value={locale}
          onValueChange={(v) => setLocale(v as AdminLocale)}
          options={ADMIN_LOCALES.map((l) => ({ value: l, label: ADMIN_LOCALE_LABELS[l] }))}
        />
        <SubmitButton busy={busy} disabled={!name.trim()}>
          {t("common.save")}
        </SubmitButton>
      </form>
    </Section>
  );
}

function PasswordForm() {
  const t = useTranslations();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if ([...next].length < 12) return setNotice({ tone: "error", text: t("errors.PASSWORD_TOO_SHORT") });
    if (next !== confirm) return setNotice({ tone: "error", text: t("password.mismatch") });
    setBusy(true);
    const res = await postJson("/api/auth/change-password", {
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (res.ok) {
      setCurrent("");
      setNext("");
      setConfirm("");
      return setNotice({ tone: "success", text: t("settings.passwordChanged") });
    }
    setNotice({
      tone: "error",
      text:
        res.code === "INVALID_PASSWORD" ? t("errors.INVALID_PASSWORD") : t(`errors.${errorKey(res.code)}`),
    });
  };
  return (
    <Section title={t("settings.password")}>
      <form onSubmit={submit} className="space-y-4 sm:max-w-md" noValidate>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <PasswordField
          label={t("settings.currentPassword")}
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <PasswordField
          label={t("settings.newPassword")}
          autoComplete="new-password"
          hint={t("password.rules")}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <PasswordField
          label={t("settings.confirmPassword")}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <SubmitButton busy={busy} disabled={!current || !next || !confirm}>
          {t("settings.changePassword")}
        </SubmitButton>
      </form>
    </Section>
  );
}

function EmailForm({ currentEmail }: { currentEmail: string }) {
  const t = useTranslations();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await postJson("/api/admin/me/email", { newEmail: email.trim(), currentPassword: password });
    setBusy(false);
    if (res.ok) {
      setNotice({ tone: "success", text: t("settings.emailSent", { email: email.trim() }) });
      setEmail("");
      setPassword("");
      return;
    }
    setNotice({ tone: "error", text: t(`errors.${errorKey(res.code)}`) });
  };
  return (
    <Section title={t("settings.email")}>
      <p className="mb-1 text-sm text-neutral-700">{t("settings.currentEmail", { email: currentEmail })}</p>
      <p className="mb-4 text-xs leading-relaxed text-neutral-500">{t("settings.emailHint")}</p>
      <form onSubmit={submit} className="space-y-4 sm:max-w-md" noValidate>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <Field
          label={t("settings.newEmail")}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <PasswordField
          label={t("settings.currentPassword")}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <SubmitButton busy={busy} disabled={!email || !password}>
          {t("settings.sendConfirmation")}
        </SubmitButton>
      </form>
    </Section>
  );
}

interface SessionRow {
  id: string;
  userAgent: string | null;
  updatedAt: string;
  current: boolean;
}

/** A short device description from the user agent, without third-party parsing. */
function describe(ua: string | null): { label: string; mobile: boolean } {
  if (!ua) return { label: "—", mobile: false };
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "";
  return {
    label: [browser, os].filter(Boolean).join(" · ") || ua.slice(0, 40),
    mobile: /Mobile|Android|iPhone/.test(ua),
  };
}

function Devices() {
  const t = useTranslations();
  const format = useFormatter();
  const [items, setItems] = useState<SessionRow[]>([]);
  const load = useCallback(async () => {
    const res = await getJson<{ items: SessionRow[] }>("/api/admin/me/sessions");
    if (res.ok) setItems(res.data.items);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);
  return (
    <Section title={t("settings.devices")}>
      <ul className="divide-y divide-neutral-100">
        {items.map((s) => {
          const d = describe(s.userAgent);
          const Icon = d.mobile ? Smartphone : Monitor;
          return (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <Icon className="size-5 shrink-0 text-neutral-500" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium text-neutral-900">
                  {d.label}
                  {s.current && <Badge tone="brand">{t("settings.thisDevice")}</Badge>}
                </p>
                <p className="text-xs text-neutral-500">
                  {t("settings.lastActive", {
                    date: format.dateTime(new Date(s.updatedAt), { dateStyle: "medium", timeStyle: "short" }),
                  })}
                </p>
              </div>
              {!s.current && (
                <button
                  type="button"
                  className={`${secondaryButton} min-h-9 px-3`}
                  onClick={async () => {
                    await sendJson("DELETE", `/api/admin/me/sessions/${s.id}`);
                    await load();
                  }}
                >
                  {t("settings.signOutDevice")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
