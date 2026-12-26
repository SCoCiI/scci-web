"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, CircleUser, LogOut, Settings } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Role } from "@scci/shared";
import { postJson } from "@/lib/admin/api";

const itemClass =
  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-neutral-700 outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700 data-[disabled]:opacity-60";

/** User name in the header; opens a menu with settings and sign-out (PRD-0004 §12). */
export function UserMenu({ name, role }: { name: string; role: Role }) {
  const t = useTranslations();
  const router = useRouter();

  async function signOut() {
    await postJson("/api/auth/sign-out", {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="inline-flex min-h-10 max-w-60 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 data-[state=open]:bg-neutral-100">
        <CircleUser className="size-5 shrink-0 text-neutral-500" aria-hidden />
        <span className="truncate">{name}</span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-52 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
        >
          <DropdownMenu.Label className="px-3 pt-1.5 pb-2 text-xs text-neutral-500">
            {t(`roles.${role}`)}
          </DropdownMenu.Label>
          <DropdownMenu.Item className={itemClass} onSelect={() => router.push("/settings")}>
            <Settings className="size-4" aria-hidden />
            {t("nav.settings")}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-neutral-200" />
          <DropdownMenu.Item className={itemClass} onSelect={() => void signOut()}>
            <LogOut className="size-4" aria-hidden />
            {t("common.signOut")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
