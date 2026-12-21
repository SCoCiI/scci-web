"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Check, Globe, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { PUBLIC_LOCALES, getLocaleInfo } from "@scci/shared";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

// Language switcher as a modal (docs/prd/0001-site-shell.md §5). No cookie is written:
// switching simply navigates to the same page under another locale prefix.
export function LanguageModal() {
  const t = useTranslations("language");
  const locale = useLocale();
  const pathname = usePathname();
  const current = getLocaleInfo(locale);

  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-neutral-200 px-3 text-sm font-medium text-neutral-700 transition hover:border-brand-500 hover:text-brand-700"
        aria-label={t("button")}
      >
        <Globe className="size-4" aria-hidden />
        <span className="hidden sm:inline">{current?.nativeName}</span>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-sm" />
        <Dialog.Content
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-white",
            "sm:inset-auto sm:start-1/2 sm:top-1/2 sm:max-h-[85dvh] sm:w-[min(44rem,calc(100vw-2rem))]",
            "sm:-translate-y-1/2 sm:rounded-2xl sm:shadow-xl sm:ltr:-translate-x-1/2 sm:rtl:translate-x-1/2",
          )}
        >
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
            <Dialog.Title className="text-lg font-semibold text-brand-700">{t("title")}</Dialog.Title>
            <Dialog.Close
              className="inline-flex size-10 items-center justify-center rounded-full text-neutral-500 transition hover:bg-neutral-100"
              aria-label={t("close")}
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{t("title")}</Dialog.Description>

          <ul className="grid grid-cols-2 gap-2 overflow-y-auto p-5 sm:grid-cols-3 md:grid-cols-4">
            {PUBLIC_LOCALES.map((l) => {
              const active = l.code === locale;
              return (
                <li key={l.code}>
                  <Link
                    href={pathname}
                    locale={l.code}
                    lang={l.code}
                    dir={l.dir}
                    hrefLang={l.code}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 text-[15px] transition",
                      active
                        ? "border-brand-500 bg-brand-50 font-semibold text-brand-700"
                        : "border-neutral-200 text-neutral-700 hover:border-brand-500 hover:bg-brand-50",
                    )}
                  >
                    <span>{l.nativeName}</span>
                    {active && <Check className="size-4 shrink-0" aria-hidden />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
