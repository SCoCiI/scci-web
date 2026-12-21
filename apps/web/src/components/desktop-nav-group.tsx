"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { NavLink } from "@/lib/nav";

export function DesktopNavGroup({ label, links }: { label: string; links: NavLink[] }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="group inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-[15px] font-medium text-neutral-700 transition outline-none hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 data-[state=open]:bg-brand-50 data-[state=open]:text-brand-700">
        {label}
        <ChevronDown className="size-4 transition group-data-[state=open]:rotate-180" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="z-50 min-w-48 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
        >
          {links.map((link) => (
            <DropdownMenu.Item key={link.href} asChild>
              <Link
                href={link.href}
                className="flex min-h-11 items-center rounded-lg px-3 text-[15px] text-neutral-700 outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700"
              >
                {link.label}
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
