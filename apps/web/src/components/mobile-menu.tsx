"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isGroup, type NavItem } from "@/lib/nav";

// Full-screen menu for small screens (docs/prd/0001-site-shell.md §3).
export function MobileMenu({ showSubscribe, nav }: { showSubscribe: boolean; nav: NavItem[] }) {
  const t = useTranslations("nav");

  const linkClass =
    "flex min-h-12 items-center rounded-lg px-3 text-base text-neutral-800 transition hover:bg-brand-50 hover:text-brand-700";

  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="inline-flex size-10 items-center justify-center rounded-full text-neutral-700 transition hover:bg-neutral-100 lg:hidden"
        aria-label={t("openMenu")}
      >
        <Menu className="size-6" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content className="fixed inset-0 z-50 flex flex-col bg-white lg:hidden">
          <div className="h-1 bg-brand-gradient" aria-hidden />
          <div className="flex h-16 items-center justify-between border-b border-neutral-200 px-4">
            <Dialog.Title className="text-lg font-semibold text-brand-700">{t("menu")}</Dialog.Title>
            <Dialog.Close
              className="inline-flex size-10 items-center justify-center rounded-full text-neutral-600 transition hover:bg-neutral-100"
              aria-label={t("closeMenu")}
            >
              <X className="size-6" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{t("menu")}</Dialog.Description>

          <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 py-4">
            <ul className="space-y-1">
              {nav.map((item) =>
                isGroup(item) ? (
                  <li key={item.label} className="pt-3 first:pt-0">
                    <p className="px-3 pb-1 text-xs font-semibold tracking-wider text-brand-500 uppercase">
                      {t(item.label)}
                    </p>
                    <ul>
                      {item.children.map((c) => (
                        <li key={c.href}>
                          <Dialog.Close asChild>
                            <Link href={c.href} className={linkClass}>
                              {t(c.label)}
                            </Link>
                          </Dialog.Close>
                        </li>
                      ))}
                    </ul>
                  </li>
                ) : (
                  <li key={item.href}>
                    <Dialog.Close asChild>
                      <Link href={item.href} className={`${linkClass} font-medium`}>
                        {t(item.label)}
                      </Link>
                    </Dialog.Close>
                  </li>
                ),
              )}
            </ul>
          </nav>

          {showSubscribe && (
            <div className="border-t border-neutral-200 p-4">
              <Dialog.Close asChild>
                <Link
                  href="/subscribe"
                  className="flex min-h-12 items-center justify-center rounded-full bg-brand-700 font-medium text-white"
                >
                  {t("subscribe")}
                </Link>
              </Dialog.Close>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
