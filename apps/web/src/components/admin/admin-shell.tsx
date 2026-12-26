"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import type { Permission, Role } from "@scci/shared";
import { visibleNav } from "@/lib/admin/nav";
import { cn } from "@/lib/cn";
import { ToastProvider } from "./toast";
import { UserMenu } from "./user-menu";

/** Signed-in layout: menu on the side (desktop) or in a drawer (mobile) (PRD-0004 §12). */
export function AdminShell({
  user,
  badges,
  children,
}: {
  user: { name: string; role: Role; permissions: Permission[] };
  /** Counts shown next to menu entries, keyed by href (e.g. events waiting for review). */
  badges?: Record<string, number>;
  children: ReactNode;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const pathname = usePathname().replace(/^\/admin(?=\/|$)/, "") || "/";
  const items = visibleNav(user.permissions);

  const nav = (
    <nav aria-label={t("nav.menu")}>
      <ul className="space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-neutral-700 hover:bg-brand-50 hover:text-brand-700",
                  active && "bg-brand-50 text-brand-700",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {t(`nav.${label}`)}
                {badges?.[href] ? (
                  <span className="ms-auto rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-900">
                    <span className="sr-only">{t("nav.pendingCount", { count: badges[href] })}</span>
                    <span aria-hidden>{badges[href]}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5">
      <Image src="/brand/logo-mark.png" alt="" width={36} height={36} className="rounded-md" />
      <div className="leading-tight">
        <p className="text-sm font-semibold text-brand-700">SCCI</p>
        <p className="text-xs text-neutral-500">{t("common.backOffice")}</p>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="min-h-dvh lg:flex">
        <aside className="hidden w-64 shrink-0 border-e border-neutral-200 bg-white p-4 lg:block">
          <div className="mb-6 px-2">{brand}</div>
          {nav}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-neutral-200 bg-white/95 px-4 backdrop-blur">
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Trigger
                aria-label={t("nav.menu")}
                className="inline-flex size-10 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 lg:hidden"
              >
                <Menu className="size-5" aria-hidden />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
                <Dialog.Content className="fixed inset-y-0 start-0 z-50 w-72 bg-white p-4 shadow-xl">
                  <div className="mb-6 flex items-center justify-between px-2">
                    {brand}
                    <Dialog.Close
                      aria-label={t("common.close")}
                      className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-neutral-100"
                    >
                      <X className="size-5" aria-hidden />
                    </Dialog.Close>
                  </div>
                  <Dialog.Title className="sr-only">{t("nav.menu")}</Dialog.Title>
                  {nav}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <div className="lg:hidden">{brand}</div>
            <div className="ms-auto min-w-0">
              <UserMenu name={user.name} role={user.role} />
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
