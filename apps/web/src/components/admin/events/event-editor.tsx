"use client";

import {
  charLength,
  EVENT_CITIES,
  EVENT_LIMITS,
  fromDublinLocal,
  missingEventFields,
  PUBLIC_LOCALES,
  REQUIRED_EVENT_LOCALES,
  type Permission,
  type PublicLocale,
} from "@scci/shared";
import { ArrowLeft, Check, Columns2, Eye, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { errorKey, getJson, postJson, sendJson, type ApiResult } from "@/lib/admin/api";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { EventBody } from "@/components/events/event-body";
import { DateTimeField } from "../date-time-field";
import { Alert } from "../form";
import { Badge, Card, ConfirmDialog, Modal, primaryButton, secondaryButton } from "../ui";
import { EventPreview } from "./event-preview";
import { useToast } from "../toast";
import { PosterField } from "./poster-field";
import { RichText } from "./rich-text";
import { emptyTranslation, formFromDetail, payloadFromForm, type EventDetail, type EventForm } from "./types";

/** A3 event editor (PRD-0005 §5.2–§5.3, SPEC-0004 §8.2–§8.4). The API enforces every rule. */

interface Me {
  id: string;
  permissions: Permission[];
}

const AUTOSAVE_MS = 30_000;
const LOCALE_INFO = Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, l])) as Record<
  PublicLocale,
  (typeof PUBLIC_LOCALES)[number]
>;
const isRequired = (l: PublicLocale) => (REQUIRED_EVENT_LOCALES as readonly string[]).includes(l);

type Transition = "submit" | "withdraw" | "reject" | "publish" | "unpublish" | "republish";

export function EventEditor({ id, me }: { id: string; me: Me }) {
  const t = useTranslations("events");
  const tc = useTranslations();
  const router = useRouter();
  const canPublish = me.permissions.includes("event:publish");
  const toast = useToast();

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [form, setForm] = useState<EventForm | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [serverMissing, setServerMissing] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [locale, setLocale] = useState<PublicLocale>("en");
  const [compare, setCompare] = useState<PublicLocale | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [removing, setRemoving] = useState<PublicLocale | null>(null);
  const [confirm, setConfirm] = useState<null | {
    message: string;
    run: () => Promise<void>;
    danger?: boolean;
  }>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await getJson<EventDetail>(`/api/admin/events/${id}`);
    if (!res.ok) {
      setLoadError(true);
      return;
    }
    setEvent(res.data);
    setForm(formFromDetail(res.data));
    setDirty(false);
    setConflict(false);
    setServerMissing([]);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const editable =
    !!event && (event.status === "draft" ? me.permissions.includes("event:manage") : canPublish);

  const update = (patch: Partial<EventForm>) => {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setDirty(true);
  };
  const updateText = (l: PublicLocale, patch: Partial<ReturnType<typeof emptyTranslation>>) => {
    setForm((f) =>
      f
        ? {
            ...f,
            translations: {
              ...f.translations,
              [l]: { ...(f.translations[l] ?? emptyTranslation()), ...patch },
            },
          }
        : f,
    );
    setDirty(true);
  };

  // Live hints: what is still missing for submission (shared with the API).
  const missing = useMemo(() => {
    if (!form) return [];
    let startsAt: Date | null = null;
    let endsAt: Date | null = null;
    try {
      startsAt = form.startsAt ? fromDublinLocal(form.startsAt) : null;
      endsAt = form.endsAt ? fromDublinLocal(form.endsAt) : null;
    } catch {
      // Incomplete input while typing.
    }
    return missingEventFields({
      startsAt,
      endsAt,
      city: form.city || null,
      hasPoster: Boolean(event?.poster),
      translations: form.translations,
    });
  }, [form, event?.poster]);
  const missingFor = (l: PublicLocale) => missing.filter((m) => m.endsWith(`.${l}`)).length;
  const isMissing = (field: string) => serverMissing.includes(field);

  /** Saves the form. Returns the new detail, or null on failure (the error is shown). */
  const save = useCallback(
    async (quiet = false): Promise<EventDetail | null> => {
      if (!event || !form || conflict) return null;
      setSaving(true);
      if (!quiet) setError(null);
      let body;
      try {
        body = { ...payloadFromForm(form), version: event.version };
      } catch {
        setSaving(false);
        setError(t("errors.startsAt"));
        return null;
      }
      const res = await sendJson<EventDetail>("PUT", `/api/admin/events/${event.id}`, body);
      setSaving(false);
      if (!res.ok) {
        handleError(res);
        return null;
      }
      setEvent(res.data);
      // Keep what the user typed meanwhile; adopt the server's path (date part may have changed).
      setForm((f) => (f ? { ...f, slug: res.data.slug } : f));
      setDirty(false);
      setSavedAt(new Date());
      setServerMissing([]);
      if (!quiet) toast(t("toast.saved"));
      return res.data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, form, conflict],
  );

  function handleError(res: Extract<ApiResult<unknown>, { ok: false }>) {
    if (res.code === "EVENT_CONFLICT") {
      setConflict(true);
      return;
    }
    if (res.code === "INCOMPLETE") {
      const fields = (res.error?.fields as string[] | undefined) ?? [];
      setServerMissing(fields);
      setError(t("errors.incomplete"));
      return;
    }
    if (res.code === "INVALID_BODY") {
      const l = res.error?.locale as PublicLocale | undefined;
      const line = res.error?.line as number | undefined;
      if (l) setLocale(l);
      setError(t("errors.invalidBody", { language: l ? LOCALE_INFO[l].nativeName : "", line: line ?? 1 }));
      return;
    }
    setError(tc(`errors.${errorKey(res.code)}`));
  }

  // Autosave drafts (SPEC-0004 §8.3).
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (!dirty || !editable || event?.status !== "draft" || conflict) return;
    const timer = setTimeout(() => void saveRef.current(true), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [dirty, editable, event?.status, conflict, form]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  async function transition(name: Transition) {
    if (!event) return;
    setError(null);
    let current = event;
    if (dirty && editable) {
      const saved = await save(true);
      if (!saved) return;
      current = saved;
    }
    const res = await postJson<EventDetail>(`/api/admin/events/${current.id}/${name}`, {
      version: current.version,
    });
    if (!res.ok) {
      handleError(res);
      return;
    }
    setEvent(res.data);
    setForm(formFromDetail(res.data));
    setDirty(false);
    toast(t(`toast.${name}`));
  }

  async function setVisibility(showInPast: boolean) {
    if (!event) return;
    const res = await sendJson<EventDetail>("PATCH", `/api/admin/events/${event.id}/visibility`, {
      showInPast,
      version: event.version,
    });
    if (!res.ok) return handleError(res);
    setEvent(res.data);
    toast(t(showInPast ? "toast.shown" : "toast.hidden"));
  }

  async function remove() {
    if (!event) return;
    const res = await sendJson("DELETE", `/api/admin/events/${event.id}`);
    if (!res.ok) return handleError(res);
    setDirty(false);
    toast(t("toast.deleted"));
    router.push("/events?tab=draft");
  }

  if (loadError) return <Alert>{tc("errors.generic")}</Alert>;
  if (!event || !form) return <p className="text-sm text-neutral-500">{tc("common.loading")}</p>;

  const locales = (Object.keys(form.translations) as PublicLocale[]).sort((a, b) => {
    const order = (l: PublicLocale) =>
      l === "en" ? 0 : l === "zh-Hans" ? 1 : 2 + PUBLIC_LOCALES.findIndex((x) => x.code === l);
    return order(a) - order(b);
  });
  const text = form.translations[locale] ?? emptyTranslation();
  const info = LOCALE_INFO[locale];
  const isCreator = event.createdById === me.id;
  const status = event.ended ? "ended" : event.status;

  const actions: ReactNode[] = [];
  const action = (key: string, label: string, run: () => void, primary = false) =>
    actions.push(
      <button key={key} type="button" className={primary ? primaryButton : secondaryButton} onClick={run}>
        {label}
      </button>,
    );
  const ask = (message: string, run: () => Promise<void>, danger = false) =>
    setConfirm({ message, run, danger });

  if (event.status === "draft" && editable) {
    action("save", t("actions.saveDraft"), () => void save());
    if (canPublish) action("publish", t("actions.publish"), () => void transition("publish"), true);
    else action("submit", t("actions.submit"), () => void transition("submit"), true);
  }
  if (event.status === "pending") {
    if (canPublish) {
      action("save", t("actions.save"), () => void save());
      action("reject", t("actions.reject"), () => ask(t("confirm.reject"), () => transition("reject")));
      action("publish", t("actions.publish"), () => void transition("publish"), true);
    }
    if (isCreator || canPublish) action("withdraw", t("actions.withdraw"), () => void transition("withdraw"));
  }
  if (event.status === "published" && canPublish) {
    action("save", t("actions.save"), () => void save(), true);
    action("unpublish", t("actions.unpublish"), () =>
      ask(t("confirm.unpublish"), () => transition("unpublish"), true),
    );
  }
  if (event.status === "unpublished" && canPublish) {
    action("save", t("actions.save"), () => void save());
    action("republish", t("actions.republish"), () => void transition("republish"), true);
  }

  return (
    <div className="space-y-6 pb-28">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/events"
          className="inline-flex items-center gap-1 text-sm text-neutral-600 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t("backToList")}
        </Link>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-900">
            {form.translations.en?.title || t("untitled")}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            <span className="text-xs text-neutral-500">
              {saving
                ? t("saving")
                : dirty
                  ? t("unsaved")
                  : savedAt
                    ? t("savedAt", { time: savedAt.toLocaleTimeString() })
                    : null}
            </span>
          </div>
        </div>
        <button type="button" className={secondaryButton} onClick={() => setPreviewOpen(true)}>
          <Eye className="size-4" aria-hidden />
          {t("preview")}
        </button>
      </div>

      {conflict && (
        <Alert>
          {t("errors.conflict")}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void load()}>
            {t("reload")}
          </button>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {!editable && <Alert tone="info">{t("readOnly")}</Alert>}

      {/* min-w-0: a fieldset is as wide as its content by default, which would let the scrolling
          tab bar and toolbar widen the page on phones. */}
      <fieldset disabled={!editable} className="min-w-0 space-y-6">
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-neutral-900">{t("sections.shared")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <DateTimeField
              label={t("fields.startsAt")}
              hint={t("irishTime")}
              value={form.startsAt}
              onChange={(v) => update({ startsAt: v })}
              invalid={isMissing("startsAt")}
              disabled={!editable}
            />
            <DateTimeField
              label={t("fields.endsAt")}
              hint={t("irishTime")}
              value={form.endsAt}
              onChange={(v) => update({ endsAt: v })}
              invalid={isMissing("endsAt") || missing.includes("endsAt")}
              disabled={!editable}
              clearable
              defaultHour={
                form.startsAt
                  ? String(Math.min(23, Number(form.startsAt.slice(11, 13)) + 2)).padStart(2, "0")
                  : "16"
              }
            />
            <SelectInput
              label={t("fields.city")}
              value={form.city}
              onChange={(v) => update({ city: v })}
              invalid={isMissing("city")}
              options={[
                { value: "", label: t("chooseCity") },
                ...EVENT_CITIES.map((c) => ({ value: c, label: tc(`places.${c}`) })),
              ]}
            />
            <TextInput
              label={t("fields.address")}
              hint={t("hints.address")}
              value={form.address}
              max={EVENT_LIMITS.address}
              onChange={(v) => update({ address: v })}
            />
            <TextInput
              label={t("fields.mapUrl")}
              type="url"
              dir="ltr"
              placeholder="https://"
              value={form.mapUrl}
              onChange={(v) => update({ mapUrl: v })}
            />
            <TextInput
              label={t("fields.registrationUrl")}
              hint={t("hints.registrationUrl")}
              type="url"
              dir="ltr"
              placeholder="https://"
              value={form.registrationUrl}
              onChange={(v) => update({ registrationUrl: v })}
            />
            <div className="sm:col-span-2">
              <PosterField
                event={event}
                editable={editable}
                onChange={(next) => {
                  // The poster is saved on its own; keep the text being edited.
                  setEvent((e) =>
                    e
                      ? { ...e, poster: next.poster, missing: next.missing, updatedAt: next.updatedAt }
                      : next,
                  );
                  toast(next.poster ? t("toast.posterChanged") : t("toast.posterRemoved"));
                }}
              />
            </div>
            <div className="sm:col-span-2">
              <TextInput
                label={t("fields.slug")}
                hint={
                  event.slugLocked
                    ? t("hints.slugLocked")
                    : t("hints.slug", { url: `/events/upcoming/${form.slug}` })
                }
                dir="ltr"
                value={form.slug}
                readOnly={event.slugLocked}
                max={EVENT_LIMITS.slug}
                onChange={(v) => update({ slug: v.toLowerCase() })}
              />
            </div>
          </div>
        </Card>

        <Card className="p-0 sm:p-0">
          <div
            className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 px-3 pt-3"
            role="tablist"
          >
            {locales.map((l) => {
              const count = missingFor(l);
              return (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={l === locale}
                  onClick={() => setLocale(l)}
                  className={cn(
                    "-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-3 text-sm font-medium",
                    l === locale
                      ? "border-brand-700 text-brand-700"
                      : "border-transparent text-neutral-600 hover:text-brand-700",
                    serverMissing.some((m) => m.endsWith(`.${l}`)) && "text-red-700",
                  )}
                >
                  {LOCALE_INFO[l].nativeName}
                  {count === 0 ? (
                    <Check className="size-4 text-green-700" aria-label={t("complete")} />
                  ) : (
                    <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-900">
                      {t("missingCount", { count })}
                    </span>
                  )}
                </button>
              );
            })}
            {editable && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="ms-1 inline-flex min-h-11 shrink-0 items-center gap-1 px-3 text-sm font-medium text-brand-700 hover:underline"
              >
                <Plus className="size-4" aria-hidden />
                {t("addLanguage")}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
            <p className="text-sm text-neutral-600">
              {isRequired(locale) ? t("requiredLanguage") : t("optionalLanguage")}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompare((c) => (c ? null : locale === "zh-Hans" ? "en" : "zh-Hans"))}
                aria-pressed={compare !== null}
                className="hidden items-center gap-1 rounded-lg px-2 py-1 text-sm text-neutral-600 hover:bg-neutral-100 lg:inline-flex"
              >
                <Columns2 className="size-4" aria-hidden />
                {t("compare")}
              </button>
              {editable && !isRequired(locale) && (
                <button
                  type="button"
                  onClick={() => setRemoving(locale)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                >
                  <X className="size-4" aria-hidden />
                  {t("removeLanguage")}
                </button>
              )}
            </div>
          </div>

          <div className={cn("grid gap-6 p-5", compare && "lg:grid-cols-2")}>
            <div className="min-w-0 space-y-4" lang={locale} dir={info.dir}>
              <TextInput
                label={t("fields.title")}
                value={text.title}
                max={EVENT_LIMITS.title}
                onChange={(v) => updateText(locale, { title: v })}
                invalid={isMissing(`title.${locale}`)}
                required
              />
              <TextInput
                label={t("fields.place")}
                hint={t("hints.place")}
                value={text.place}
                max={EVENT_LIMITS.place}
                onChange={(v) => updateText(locale, { place: v })}
                invalid={isMissing(`place.${locale}`)}
                required
              />
              <TextArea
                label={t("fields.summary")}
                hint={t("hints.summary")}
                value={text.summary}
                max={EVENT_LIMITS.summary}
                onChange={(v) => updateText(locale, { summary: v })}
                invalid={isMissing(`summary.${locale}`)}
              />
              {event.poster && (
                <TextInput
                  label={t("fields.posterAlt")}
                  hint={t("hints.posterAlt")}
                  value={text.posterAlt}
                  max={EVENT_LIMITS.posterAlt}
                  onChange={(v) => updateText(locale, { posterAlt: v })}
                  invalid={isMissing(`posterAlt.${locale}`)}
                />
              )}
              <BodyField
                key={locale}
                locale={locale}
                dir={info.dir}
                value={text.body}
                onChange={(v) => updateText(locale, { body: v })}
                readOnly={!editable}
              />
            </div>
            {compare && (
              <ComparePanel
                locale={compare}
                choices={locales.filter((l) => l !== locale)}
                onChoose={setCompare}
                text={form.translations[compare]}
              />
            )}
          </div>
        </Card>
      </fieldset>

      {event.ended && canPublish && (
        <Card>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 accent-brand-700"
              checked={event.showInPast}
              onChange={(e) => void setVisibility(e.target.checked)}
            />
            <span>
              <span className="font-medium text-neutral-900">{t("showInPast")}</span>
              <span className="block text-sm text-neutral-600">{t("hints.showInPast")}</span>
            </span>
          </label>
        </Card>
      )}

      {canPublish && (event.status === "published" || event.status === "unpublished") && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium text-neutral-900">{t("customPage.title")}</p>
              <p className="text-sm text-neutral-600">{t("customPage.hint")}</p>
            </div>
            {/* A same-origin download link sends the session cookie; the API answers with an attachment. */}
            <a href={`/api/admin/events/${event.id}/export`} download className={secondaryButton}>
              {t("customPage.download")}
            </a>
          </div>
        </Card>
      )}

      {event.status === "draft" && !event.publishedAt && editable && (
        <div>
          <button
            type="button"
            className="text-sm font-medium text-red-700 hover:underline"
            onClick={() => ask(t("confirm.delete"), remove, true)}
          >
            {t("actions.delete")}
          </button>
        </div>
      )}

      {actions.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur lg:ps-68">
          <div className="mx-auto flex max-w-5xl flex-wrap justify-end gap-3">{actions}</div>
        </div>
      )}

      <AddLanguage
        open={addOpen}
        onOpenChange={setAddOpen}
        existing={locales}
        onAdd={(l) => {
          updateText(l, {});
          setLocale(l);
          setAddOpen(false);
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        message={removing ? t("confirm.removeLanguage", { language: LOCALE_INFO[removing].nativeName }) : ""}
        danger
        onConfirm={async () => {
          if (!removing) return;
          setForm((f) => {
            if (!f) return f;
            const next = { ...f.translations };
            delete next[removing];
            return { ...f, translations: next };
          });
          setDirty(true);
          setLocale("en");
        }}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        onConfirm={async () => {
          await confirm?.run();
        }}
      />
      <EventPreview
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        form={form}
        poster={event.poster}
        locales={locales}
        initial={locale}
      />
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("events.status");
  const tone =
    status === "published"
      ? "green"
      : status === "pending"
        ? "amber"
        : status === "unpublished"
          ? "red"
          : "neutral";
  return <Badge tone={tone}>{t(status)}</Badge>;
}

// ── Fields ───────────────────────────────────────────────────────────────────────

const inputClass =
  "block min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-[15px] text-neutral-900 hover:border-brand-500 focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:bg-neutral-50 read-only:bg-neutral-50 aria-[invalid=true]:border-red-500";

function Label({ id, label, count, max }: { id: string; label: string; count?: number; max?: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      {max !== undefined && (
        <span
          className={cn("text-xs tabular-nums", (count ?? 0) > max ? "text-red-700" : "text-neutral-500")}
        >
          {count ?? 0} / {max}
        </span>
      )}
    </div>
  );
}

function TextInput({
  label,
  hint,
  value,
  onChange,
  max,
  invalid,
  type = "text",
  ...rest
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  invalid?: boolean;
  type?: string;
  dir?: string;
  placeholder?: string;
  min?: string;
  readOnly?: boolean;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label id={id} label={label} count={max ? charLength(value) : undefined} max={max} />
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || (max !== undefined && charLength(value) > max)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={inputClass}
        {...rest}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-neutral-500">
          {hint}
        </p>
      )}
    </div>
  );
}

function TextArea({
  label,
  hint,
  value,
  onChange,
  max,
  invalid,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  invalid?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label id={id} label={label} count={charLength(value)} max={max} />
      <textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || charLength(value) > max}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={cn(inputClass, "py-2 leading-relaxed")}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-neutral-500">
          {hint}
        </p>
      )}
    </div>
  );
}

function SelectInput({
  label,
  value,
  onChange,
  options,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  invalid?: boolean;
}) {
  return (
    <Select
      fullWidth
      label={label}
      value={value}
      onValueChange={onChange}
      options={options}
      invalid={invalid}
      className="gap-1.5"
    />
  );
}

function BodyField({
  locale,
  dir,
  value,
  onChange,
  readOnly,
}: {
  locale: PublicLocale;
  dir: "ltr" | "rtl";
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
}) {
  const t = useTranslations("events");
  const labelId = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span id={labelId} className="text-sm font-medium text-neutral-700">
          {t("fields.body")}
        </span>
        <span
          className={cn(
            "text-xs tabular-nums",
            charLength(value) > EVENT_LIMITS.body ? "text-red-700" : "text-neutral-500",
          )}
        >
          {charLength(value)} / {EVENT_LIMITS.body}
        </span>
      </div>
      {readOnly ? (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
          <EventBody markdown={value} />
        </div>
      ) : (
        <RichText
          id={`body-${locale}`}
          value={value}
          onChange={onChange}
          labelledBy={labelId}
          dir={dir}
          lang={locale}
        />
      )}
      <p className="text-xs text-neutral-500">{t("hints.body")}</p>
    </div>
  );
}

function ComparePanel({
  locale,
  choices,
  onChoose,
  text,
}: {
  locale: PublicLocale;
  choices: PublicLocale[];
  onChoose: (l: PublicLocale) => void;
  text: ReturnType<typeof emptyTranslation> | undefined;
}) {
  const t = useTranslations("events");
  const info = LOCALE_INFO[locale];
  return (
    <aside className="space-y-3 rounded-xl bg-neutral-50 p-4" aria-label={t("compare")}>
      <Select
        size="sm"
        labelPosition="inline"
        label={t("compareWith")}
        value={locale}
        onValueChange={(v) => onChoose(v as PublicLocale)}
        options={choices.map((l) => ({ value: l, label: LOCALE_INFO[l].nativeName, lang: l }))}
      />
      <div lang={locale} dir={info.dir} className="space-y-3 text-[15px]">
        <p className="text-lg font-semibold text-neutral-900">{text?.title || "—"}</p>
        <p className="text-neutral-700">{text?.place || "—"}</p>
        <p className="text-neutral-700">{text?.summary || "—"}</p>
        {text?.body && <EventBody markdown={text.body} />}
      </div>
    </aside>
  );
}

function AddLanguage({
  open,
  onOpenChange,
  existing,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: PublicLocale[];
  onAdd: (l: PublicLocale) => void;
}) {
  const t = useTranslations("events");
  const available = PUBLIC_LOCALES.filter((l) => !existing.includes(l.code));
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("addLanguage")}>
      <ul className="grid grid-cols-2 gap-2">
        {available.map((l) => (
          <li key={l.code}>
            <button
              type="button"
              lang={l.code}
              onClick={() => onAdd(l.code)}
              className="min-h-11 w-full rounded-xl border border-neutral-200 px-3 text-start text-[15px] hover:border-brand-500 hover:text-brand-700"
            >
              {l.nativeName}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
