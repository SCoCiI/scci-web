"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SubmitButton } from "./form";

/** Shared back-office UI: modal, confirmation, badges, page header. */

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <Dialog.Content className="fixed inset-x-4 top-[10vh] z-50 mx-auto max-w-md rounded-2xl bg-white p-6 shadow-xl focus:outline-none">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-bold text-brand-900">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm leading-relaxed text-neutral-600">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label={t("close")}
              className="-me-2 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-100"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Asks before a consequential action (PRD-0004 §9). */
export function ConfirmDialog({
  open,
  onOpenChange,
  message,
  onConfirm,
  danger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: string;
  onConfirm: () => Promise<void>;
  danger?: boolean;
}) {
  const t = useTranslations("common");
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("confirm")} description={message}>
      <form
        className="flex justify-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onConfirm();
          setBusy(false);
          onOpenChange(false);
        }}
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="min-h-11 rounded-xl px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
        >
          {t("cancel")}
        </button>
        <div className={cn("w-auto", danger && "[&_button]:bg-red-700 [&_button:hover]:bg-red-800")}>
          <SubmitButton busy={busy}>{t("confirm")}</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

const badgeTones = {
  neutral: "bg-neutral-100 text-neutral-700",
  brand: "bg-brand-50 text-brand-700",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
  green: "bg-green-50 text-green-800",
} as const;

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof badgeTones;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold text-brand-900">{title}</h1>
      {children}
    </div>
  );
}

export function NativeSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-xl border border-neutral-300 bg-white px-3 text-[15px] font-normal text-neutral-900 hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-brand-500"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6", className)}>
      {children}
    </section>
  );
}

export const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white transition hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60";
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 hover:border-brand-500 hover:text-brand-700 disabled:opacity-60";
