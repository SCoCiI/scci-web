"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { AdminLocale } from "@scci/shared";
import { ADMIN_LOCALE_LABELS, ADMIN_LOCALES } from "@/lib/admin/locale";

/** Language links before sign-in; keeps other query parameters such as an activation token. */
export function LanguageLinks({ current, label }: { current: AdminLocale; label: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const hrefFor = (locale: AdminLocale) => {
    const next = new URLSearchParams(params);
    next.set("lang", locale);
    // The proxy maps /x to /admin/x internally; links use the public path.
    return `${pathname.replace(/^\/admin(?=\/|$)/, "") || "/"}?${next}`;
  };
  return (
    <nav aria-label={label} className="mt-6 flex justify-center gap-4 text-sm">
      {ADMIN_LOCALES.map((l) => (
        <a
          key={l}
          href={hrefFor(l)}
          lang={l}
          aria-current={l === current ? "true" : undefined}
          className="text-neutral-500 hover:text-brand-700 aria-[current]:font-semibold aria-[current]:text-brand-700"
        >
          {ADMIN_LOCALE_LABELS[l]}
        </a>
      ))}
    </nav>
  );
}
