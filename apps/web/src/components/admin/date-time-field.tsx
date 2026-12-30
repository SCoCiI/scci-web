"use client";

import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { DayPicker } from "react-day-picker";
import { enIE, zhCN, zhTW } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { primaryButton, secondaryButton } from "./ui";

/**
 * Date and time picker in the back-office language (replaces the browser's datetime-local,
 * whose language follows the browser, not the page). The value is a wall-clock time string,
 * YYYY-MM-DDTHH:mm, so no time-zone conversion happens here; callers interpret it as Irish time.
 */

const LOCALES = { "zh-Hans": zhCN, "zh-Hant": zhTW, en: enIE } as const;
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

const parse = (value: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  return m
    ? { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), hour: m[4]!, minute: m[5]! }
    : null;
};
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DateTimeField({
  label,
  hint,
  value,
  onChange,
  invalid,
  clearable,
  disabled,
  defaultHour = "14",
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  /** Optional fields can be emptied again. */
  clearable?: boolean;
  disabled?: boolean;
  /** Hour suggested when a date is picked first. */
  defaultHour?: string;
}) {
  const t = useTranslations("dateTime");
  const locale = useLocale() as keyof typeof LOCALES;
  const id = useId();
  const [open, setOpen] = useState(false);
  const current = parse(value);
  const [month, setMonth] = useState<Date>(current?.date ?? new Date());

  const set = (date: Date, hour: string, minute: string) => onChange(`${ymd(date)}T${hour}:${minute}`);
  // Times are snapped to the 5-minute list, keeping a value saved before (e.g. 14:07) selectable.
  const minutes =
    current && !MINUTES.includes(current.minute) ? [...MINUTES, current.minute].sort() : MINUTES;

  const display = current
    ? new Intl.DateTimeFormat(locale, {
        weekday: "short",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(`${value}:00`))
    : t("choose");

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-neutral-700">
        {label}
      </label>
      <div className="flex gap-2">
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger
            id={id}
            disabled={disabled}
            aria-invalid={invalid}
            aria-describedby={hint ? `${id}-hint` : undefined}
            className={cn(
              "flex min-h-11 w-full items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 text-start text-[15px] hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:bg-neutral-50 aria-[invalid=true]:border-red-500",
              !current && "text-neutral-400",
            )}
          >
            <CalendarDays className="size-5 shrink-0 text-brand-500" aria-hidden />
            <span className="truncate text-neutral-900">
              {current ? display : <span className="text-neutral-400">{display}</span>}
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={6}
              collisionPadding={12}
              className="z-50 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl"
            >
              <DayPicker
                mode="single"
                locale={LOCALES[locale] ?? zhCN}
                weekStartsOn={1}
                month={month}
                onMonthChange={setMonth}
                selected={current?.date}
                onSelect={(date) => date && set(date, current?.hour ?? defaultHour, current?.minute ?? "00")}
                className="rdp-scci"
              />
              <div className="mt-2 flex items-center gap-2 border-t border-neutral-100 pt-3 text-sm">
                <span className="text-neutral-600">{t("time")}</span>
                <Select
                  size="sm"
                  labelPosition="hidden"
                  label={t("hour")}
                  value={current?.hour ?? ""}
                  placeholder="--"
                  disabled={!current}
                  onValueChange={(h) => current && set(current.date, h, current.minute)}
                  options={HOURS.map((h) => ({ value: h, label: h }))}
                  triggerClassName="tabular-nums"
                />
                <span aria-hidden>:</span>
                <Select
                  size="sm"
                  labelPosition="hidden"
                  label={t("minute")}
                  value={current?.minute ?? ""}
                  placeholder="--"
                  disabled={!current}
                  onValueChange={(m) => current && set(current.date, current.hour, m)}
                  options={minutes.map((m) => ({ value: m, label: m }))}
                  triggerClassName="tabular-nums"
                />
                <Popover.Close className={cn(primaryButton, "ms-auto min-h-10 px-4")} disabled={!current}>
                  {t("done")}
                </Popover.Close>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {clearable && current && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("clear")}
            title={t("clear")}
            className={cn(secondaryButton, "w-11 shrink-0 px-0")}
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-neutral-500">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Date-only picker (YYYY-MM-DD) in the back-office language, replacing the browser's
 * <input type="date">. Picking a day closes it.
 */
export function DateField({
  label,
  value,
  onChange,
  clearable,
  min,
  max,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  clearable?: boolean;
  /** Earliest and latest selectable days, YYYY-MM-DD. */
  min?: string;
  max?: string;
  invalid?: boolean;
}) {
  const t = useTranslations("dateTime");
  const locale = useLocale() as keyof typeof LOCALES;
  const id = useId();
  const [open, setOpen] = useState(false);
  const toDate = (v: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
  };
  const current = toDate(value);
  const [month, setMonth] = useState<Date>(current ?? toDate(max ?? "") ?? new Date());
  const disabledDays = [
    ...(min && toDate(min) ? [{ before: toDate(min)! }] : []),
    ...(max && toDate(max) ? [{ after: toDate(max)! }] : []),
  ];

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      <div className="flex gap-2">
        <Popover.Root
          open={open}
          onOpenChange={(o) => {
            if (o && current) setMonth(current);
            setOpen(o);
          }}
        >
          <Popover.Trigger
            id={id}
            aria-invalid={invalid}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 text-start text-[15px] hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 aria-[invalid=true]:border-red-500"
          >
            <CalendarDays className="size-5 shrink-0 text-brand-500" aria-hidden />
            <span className={cn("truncate", current ? "text-neutral-900" : "text-neutral-400")}>
              {current
                ? new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric" }).format(
                    current,
                  )
                : t("chooseDate")}
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={6}
              collisionPadding={12}
              className="z-50 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl"
            >
              <DayPicker
                mode="single"
                locale={LOCALES[locale] ?? zhCN}
                weekStartsOn={1}
                month={month}
                onMonthChange={setMonth}
                selected={current}
                disabled={disabledDays}
                onSelect={(date) => {
                  if (!date) return;
                  onChange(ymd(date));
                  setOpen(false);
                }}
                className="rdp-scci"
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {clearable && current && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("clear")}
            title={t("clear")}
            className={cn(secondaryButton, "w-11 shrink-0 px-0")}
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
