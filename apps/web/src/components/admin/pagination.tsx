"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { pageItems } from "@/lib/admin/pagination";
import { cn } from "@/lib/cn";

const cell =
  "inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm tabular-nums transition focus-visible:outline-2 focus-visible:outline-brand-500";

/** Page-number pagination for back-office lists; hidden when everything fits on one page. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const t = useTranslations("common");
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;
  const go = (p: number) => {
    onPageChange(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <nav aria-label={t("pagination")} className="mt-4 flex flex-col items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          onClick={() => go(page - 1)}
          disabled={page <= 1}
          aria-label={t("previousPage")}
          className={cn(
            cell,
            "text-brand-700 hover:bg-brand-50 disabled:text-neutral-300 disabled:hover:bg-transparent",
          )}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </button>
        {pageItems(page, totalPages).map((p, i) =>
          p === null ? (
            <span key={`gap-${i}`} className={cn(cell, "text-neutral-400")} aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => go(p)}
              aria-current={p === page ? "page" : undefined}
              aria-label={t("pageN", { page: p })}
              className={cn(
                cell,
                p === page
                  ? "bg-brand-700 font-semibold text-white"
                  : "text-neutral-700 hover:bg-brand-50 hover:text-brand-700",
              )}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => go(page + 1)}
          disabled={page >= totalPages}
          aria-label={t("nextPage")}
          className={cn(
            cell,
            "text-brand-700 hover:bg-brand-50 disabled:text-neutral-300 disabled:hover:bg-transparent",
          )}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </button>
      </div>
      <p className="text-xs text-neutral-500">{t("totalItems", { total })}</p>
    </nav>
  );
}
