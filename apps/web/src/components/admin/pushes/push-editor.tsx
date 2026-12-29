"use client";

import {
  charLength,
  missingPushFields,
  PUSH_SUBJECT_MAX,
  SUBSCRIPTION_LOCALES,
  type SubscriptionLocale,
} from "@scci/shared";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, Eye, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { errorKey, getJson, postJson, sendJson, type ApiResult } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { Alert } from "../form";
import { EventBody } from "@/components/events/event-body";
import { RichText } from "../events/rich-text";
import { useToast } from "../toast";
import { Card, ConfirmDialog, primaryButton, secondaryButton } from "../ui";
import { PushStatusBadge } from "./pushes-page";

/** A5 editor (PRD-0007 §4.2–§4.5, SPEC-0006 §9). */

type Text = { subject: string; body: string };
interface PushDetail {
  id: string;
  status: "draft" | "sending" | "sent";
  version: number;
  translations: Record<SubscriptionLocale, Text>;
  missing: string[];
  sentAt: string | null;
  recipientCount: number;
  unsubscribeCount: number;
  stats: {
    queued: number;
    sent: number;
    failed: number;
    skipped: number;
    bounced: number;
    complained: number;
  } | null;
}

const LANG: Record<SubscriptionLocale, string> = { "zh-Hans": "简体中文", en: "English" };

export function PushEditor({ id }: { id: string }) {
  const t = useTranslations("pushes");
  const tc = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const toast = useToast();
  const [push, setPush] = useState<PushDetail | null>(null);
  const [text, setText] = useState<Record<SubscriptionLocale, Text> | null>(null);
  const [locale, setLocale] = useState<SubscriptionLocale>("zh-Hans");
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "send" | "delete">(null);
  const [counts, setCounts] = useState<{ total: number; byLocale: Record<string, number> } | null>(null);

  const load = useCallback(async () => {
    const res = await getJson<PushDetail>(`/api/admin/pushes/${id}`);
    if (!res.ok) return setError(tc(`errors.${errorKey(res.code)}`));
    setPush(res.data);
    setText(res.data.translations);
    setDirty(false);
  }, [id, tc]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  // While sending, refresh the progress every 3 seconds.
  useEffect(() => {
    if (push?.status !== "sending") return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [push?.status, load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function showError(res: Extract<ApiResult<unknown>, { ok: false }>) {
    if (res.code === "EVENT_CONFLICT") return setError(t("errors.conflict"));
    if (res.code === "INCOMPLETE") return setError(t("errors.incomplete"));
    if (res.code === "INVALID_BODY") {
      const l = res.error?.locale as SubscriptionLocale | undefined;
      if (l) setLocale(l);
      return setError(
        t("errors.invalidBody", { language: l ? LANG[l] : "", line: (res.error?.line as number) ?? 1 }),
      );
    }
    setError(tc(`errors.${errorKey(res.code)}`));
  }

  async function save(quiet = false): Promise<PushDetail | null> {
    if (!push || !text) return null;
    const res = await sendJson<PushDetail>("PUT", `/api/admin/pushes/${push.id}`, {
      translations: text,
      version: push.version,
    });
    if (!res.ok) {
      showError(res);
      return null;
    }
    setPush(res.data);
    setDirty(false);
    setError(null);
    if (!quiet) toast(t("toast.saved"));
    return res.data;
  }

  if (!push || !text)
    return error ? (
      <Alert>{error}</Alert>
    ) : (
      <p className="text-sm text-neutral-500">{tc("common.loading")}</p>
    );

  const editable = push.status === "draft";
  const missing = missingPushFields(text);
  const current = text[locale];
  const update = (patch: Partial<Text>) => {
    setText((all) => (all ? { ...all, [locale]: { ...all[locale], ...patch } } : all));
    setDirty(true);
  };

  return (
    <div className="space-y-6 pb-28">
      <Link
        href="/pushes"
        className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToList")}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-900">
            {text["zh-Hans"].subject || text.en.subject || t("untitled")}
          </h1>
          <div className="mt-2 flex items-center gap-2">
            <PushStatusBadge status={push.status} />
            {dirty && <span className="text-xs text-neutral-500">{t("unsaved")}</span>}
          </div>
        </div>
        <button
          type="button"
          className={secondaryButton}
          onClick={async () => {
            const res = await postJson<{ html: string }>("/api/admin/pushes/preview", { locale, ...current });
            if (res.ok) setPreview(res.data.html);
          }}
        >
          <Eye className="size-4" aria-hidden />
          {t("preview")}
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      {push.status !== "draft" && push.stats && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-neutral-900">
            {push.status === "sending" ? t("progress") : t("results")}
          </h2>
          {push.status === "sending" && (
            <div className="mb-4">
              <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="h-full bg-brand-500 transition-all"
                  style={{
                    width: `${push.recipientCount ? ((push.recipientCount - push.stats.queued) / push.recipientCount) * 100 : 100}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-sm text-neutral-600">
                {t("progressText", {
                  done: push.recipientCount - push.stats.queued,
                  total: push.recipientCount,
                })}
              </p>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ["recipients", push.recipientCount],
                ["sent", push.stats.sent],
                ["failed", push.stats.failed],
                ["bounced", push.stats.bounced],
                ["complained", push.stats.complained],
                ["unsubscribed", push.unsubscribeCount],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="rounded-xl bg-neutral-50 px-4 py-3">
                <dt className="text-xs text-neutral-500">{t(`stats.${key}`)}</dt>
                <dd className="text-xl font-semibold text-neutral-900 tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {push.sentAt && (
            <p className="mt-3 text-xs text-neutral-500">
              {t("sentAt", {
                time: format.dateTime(new Date(push.sentAt), { dateStyle: "medium", timeStyle: "short" }),
              })}
            </p>
          )}
        </Card>
      )}

      <Card className="p-0 sm:p-0">
        <div role="tablist" className="flex gap-1 border-b border-neutral-200 px-3 pt-3">
          {SUBSCRIPTION_LOCALES.map((l) => {
            const count = missing.filter((m) => m.endsWith(`.${l}`)).length;
            return (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={l === locale}
                onClick={() => setLocale(l)}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium",
                  l === locale ? "border-brand-700 text-brand-700" : "border-transparent text-neutral-600",
                )}
              >
                {LANG[l]}
                {count > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-900">
                    {t("missingCount", { count })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <fieldset disabled={!editable} className="min-w-0 space-y-4 p-5" lang={locale}>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor="push-subject" className="text-sm font-medium text-neutral-700">
                {t("subject")}
              </label>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  charLength(current.subject) > PUSH_SUBJECT_MAX ? "text-red-700" : "text-neutral-500",
                )}
              >
                {charLength(current.subject)} / {PUSH_SUBJECT_MAX}
              </span>
            </div>
            <input
              id="push-subject"
              value={current.subject}
              onChange={(e) => update({ subject: e.target.value })}
              className="block min-h-11 w-full rounded-xl border border-neutral-300 px-3 text-[15px] disabled:bg-neutral-50"
            />
          </div>
          <div className="space-y-1.5">
            <span id="push-body-label" className="text-sm font-medium text-neutral-700">
              {t("body")}
            </span>
            {editable ? (
              <RichText
                key={locale}
                id={`push-body-${locale}`}
                value={current.body}
                onChange={(v) => update({ body: v })}
                labelledBy="push-body-label"
                dir="ltr"
                lang={locale}
              />
            ) : (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
                <EventBody markdown={current.body} />
              </div>
            )}
          </div>
        </fieldset>
      </Card>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur lg:ps-68">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              className="me-auto text-sm font-medium text-red-700 hover:underline"
              onClick={() => setConfirm("delete")}
            >
              {t("delete")}
            </button>
            <button type="button" className={secondaryButton} onClick={() => void save()}>
              {t("save")}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={async () => {
                if (dirty && !(await save(true))) return;
                const res = await postJson<{ to: string }>(`/api/admin/pushes/${push.id}/test`, { locale });
                if (res.ok) toast(t("toast.testSent", { email: res.data.to, language: LANG[locale] }));
                else showError(res);
              }}
            >
              {t("test", { language: LANG[locale] })}
            </button>
            <button
              type="button"
              className={primaryButton}
              onClick={async () => {
                if (dirty && !(await save(true))) return;
                if (missing.length) return setError(t("errors.incomplete"));
                const res = await getJson<{ total: number; byLocale: Record<string, number> }>(
                  "/api/admin/pushes/stats",
                );
                if (res.ok) setCounts(res.data);
                setConfirm("send");
              }}
            >
              <Send className="size-4" aria-hidden />
              {t("send")}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirm === "send"}
        onOpenChange={(o) => !o && setConfirm(null)}
        message={t("confirmSend", {
          total: counts?.total ?? 0,
          zh: counts?.byLocale["zh-Hans"] ?? 0,
          en: counts?.byLocale.en ?? 0,
        })}
        onConfirm={async () => {
          const res = await postJson<PushDetail>(`/api/admin/pushes/${push.id}/send`, {
            version: push.version,
          });
          if (!res.ok) return showError(res);
          setPush(res.data);
          toast(t("toast.sending"));
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        message={t("confirmDelete")}
        danger
        onConfirm={async () => {
          const res = await sendJson("DELETE", `/api/admin/pushes/${push.id}`);
          if (!res.ok) return showError(res);
          setDirty(false);
          toast(t("toast.deleted"));
          router.push("/pushes");
        }}
      />

      <Dialog.Root open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
          <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-2xl bg-white shadow-xl sm:inset-6">
            <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3">
              <Dialog.Title className="font-bold text-brand-900">
                {t("preview")} · {LANG[locale]}
              </Dialog.Title>
              <Dialog.Close
                aria-label={tc("common.close")}
                className="ms-auto inline-flex size-9 items-center justify-center rounded-lg hover:bg-neutral-100"
              >
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
            {/* The email HTML is built by our API from escaped text; sandboxed anyway. */}
            <iframe
              title={t("preview")}
              srcDoc={preview ?? ""}
              sandbox=""
              className="flex-1 bg-neutral-100"
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
