"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { fromDublinLocal, PUBLIC_LOCALES, type PublicLocale } from "@scci/shared";
import { Monitor, Smartphone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { EventDetailView } from "@/components/events/event-detail-view";
import { cn } from "@/lib/cn";
import { formatEventWhen } from "@/lib/event-format";
import type { EventForm } from "./types";

/**
 * Preview of the public detail page with the current form, saved or not (SPEC-0004 §8.4).
 * Rendered entirely inside the back office; buttons and labels use the back-office language.
 */
export function EventPreview({
  open,
  onOpenChange,
  form,
  poster,
  locales,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: EventForm;
  poster: { url: string; width: number; height: number } | null;
  locales: PublicLocale[];
  initial: PublicLocale;
}) {
  const t = useTranslations("events");
  const tc = useTranslations();
  const [locale, setLocale] = useState<PublicLocale>(initial);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset to the editor's language on open
    if (open) setLocale(initial);
  }, [open, initial]);

  const text = form.translations[locale];
  const info = PUBLIC_LOCALES.find((l) => l.code === locale)!;
  let when = { date: "—", time: "" };
  try {
    when = formatEventWhen(
      locale,
      fromDublinLocal(form.startsAt),
      form.endsAt ? fromDublinLocal(form.endsAt) : null,
    );
  } catch {
    // Start time not filled in yet.
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-2xl bg-neutral-100 shadow-xl sm:inset-6">
          <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3">
            <Dialog.Title className="text-base font-bold text-brand-900">{t("preview")}</Dialog.Title>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as PublicLocale)}
              aria-label={tc("common.language")}
              className="min-h-9 rounded-lg border border-neutral-300 bg-white px-2 text-sm"
            >
              {locales.map((l) => (
                <option key={l} value={l}>
                  {PUBLIC_LOCALES.find((x) => x.code === l)!.nativeName}
                </option>
              ))}
            </select>
            <div
              className="flex rounded-lg border border-neutral-300 p-0.5"
              role="group"
              aria-label={t("previewWidth")}
            >
              {[
                { key: false, icon: Monitor, label: t("desktop") },
                { key: true, icon: Smartphone, label: t("mobile") },
              ].map(({ key, icon: Icon, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={mobile === key}
                  aria-label={label}
                  title={label}
                  onClick={() => setMobile(key)}
                  className={cn(
                    "rounded-md p-1.5",
                    mobile === key ? "bg-brand-50 text-brand-700" : "text-neutral-600",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              ))}
            </div>
            <Dialog.Close
              aria-label={tc("common.close")}
              className="ms-auto inline-flex size-9 items-center justify-center rounded-lg hover:bg-neutral-100"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div
              className={cn(
                "mx-auto bg-white p-5 shadow-sm sm:p-8",
                mobile ? "max-w-[390px] rounded-[2rem] border-8 border-neutral-800" : "max-w-3xl rounded-xl",
              )}
            >
              <EventDetailView
                event={{
                  title: text?.title || "—",
                  place: text?.place || "",
                  cityName: form.city ? tc(`places.${form.city}`) : null,
                  summary: text?.summary ?? "",
                  body: text?.body ?? "",
                  date: when.date,
                  time: when.time ? t("timeWithZone", { time: when.time }) : "",
                  address: form.address || null,
                  mapUrl: form.mapUrl || null,
                  registrationUrl: form.registrationUrl || null,
                  poster: poster ? { ...poster, alt: text?.posterAlt ?? "" } : null,
                  lang: locale,
                  dir: info.dir,
                }}
                labels={{
                  register: t("public.register"),
                  addToCalendar: t("public.addToCalendar"),
                  map: t("public.map"),
                }}
                calendarUrl="#"
              />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
