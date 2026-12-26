"use client";

import { EVENT_TABS, PUBLIC_LOCALES, type EventTab, type Permission, type PublicLocale } from "@scci/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { getJson } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { Alert } from "../form";
import { Card, PageHeader, primaryButton, secondaryButton } from "../ui";
import { StatusBadge } from "./event-editor";

/** A3 list (PRD-0005 §5.1): one tab per state, newest work first. */

interface Row {
  id: string;
  slug: string;
  status: string;
  ended: boolean;
  startsAt: string;
  city: string | null;
  showInPast: boolean;
  locales: PublicLocale[];
  translations: Partial<Record<PublicLocale, { title: string; place: string }>>;
  updatedBy: { id: string; name: string };
  updatedAt: string;
}

const nativeName = (l: string) => PUBLIC_LOCALES.find((x) => x.code === l)?.nativeName ?? l;

export function EventsPage({ permissions }: { permissions: Permission[] }) {
  const t = useTranslations("events");
  const tc = useTranslations();
  const format = useFormatter();
  const uiLocale = useLocale() as PublicLocale;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (EVENT_TABS as readonly string[]).includes(params.get("tab") ?? "")
    ? (params.get("tab") as EventTab)
    : "upcoming";

  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<number | null>(null);

  const fetchPage = useCallback(
    async (from?: number) => {
      const qs = new URLSearchParams({ tab });
      if (from) qs.set("cursor", String(from));
      const res = await getJson<{ items: Row[]; nextCursor: number | null }>(`/api/admin/events?${qs}`);
      if (!res.ok) {
        setFailed(true);
        return;
      }
      setRows((prev) => (from ? [...(prev ?? []), ...res.data.items] : res.data.items));
      setCursor(res.data.nextCursor);
    },
    [tab],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on tab change
    setRows(null);
    void fetchPage();
  }, [fetchPage]);

  useEffect(() => {
    if (!permissions.includes("event:publish")) return;
    void getJson<{ count: number }>("/api/admin/events/pending-count").then(
      (r) => r.ok && setPending(r.data.count),
    );
  }, [permissions, tab]);

  /** Title in the interface language, else English. */
  const titleOf = (r: Row) =>
    r.translations[uiLocale]?.title ||
    r.translations.en?.title ||
    r.translations["zh-Hans"]?.title ||
    t("untitled");
  const placeOf = (r: Row) => r.translations[uiLocale]?.place || r.translations.en?.place || "";

  return (
    <div>
      <PageHeader title={t("title")}>
        <Link href="/events/new" className={primaryButton}>
          <Plus className="size-4" aria-hidden />
          {t("new")}
        </Link>
      </PageHeader>

      <nav aria-label={t("tabs.label")} className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-1 border-b border-neutral-200">
          {EVENT_TABS.map((key) => (
            <li key={key}>
              <button
                type="button"
                aria-current={key === tab ? "page" : undefined}
                onClick={() => router.replace(`${pathname}?tab=${key}`)}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap",
                  key === tab
                    ? "border-brand-700 text-brand-700"
                    : "border-transparent text-neutral-600 hover:text-brand-700",
                )}
              >
                {t(`tabs.${key}`)}
                {key === "pending" && pending ? (
                  <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-900">{pending}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {failed && <Alert>{tc("errors.generic")}</Alert>}
      {!rows && !failed && <p className="text-sm text-neutral-500">{tc("common.loading")}</p>}
      {rows && rows.length === 0 && (
        <Card>
          <p className="text-sm text-neutral-600">{t(`empty.${tab}`)}</p>
        </Card>
      )}
      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/events/${r.id}`}
                className="block rounded-2xl border border-neutral-200 bg-white p-4 hover:border-brand-500 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-900">{titleOf(r)}</p>
                    <p className="mt-1 text-sm text-neutral-600">
                      {format.dateTime(new Date(r.startsAt), {
                        timeZone: "Europe/Dublin",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                      {(placeOf(r) || r.city) && " · "}
                      {[placeOf(r), r.city ? tc(`places.${r.city}`) : ""].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.ended && !r.showInPast && (
                      <span className="text-xs text-neutral-500">{t("hiddenFromPast")}</span>
                    )}
                    <StatusBadge status={r.ended ? "ended" : r.status} />
                  </div>
                </div>
                <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-500">
                  <span>{r.locales.map(nativeName).join(" · ")}</span>
                  <span>
                    {t("lastEdited", {
                      name: r.updatedBy.name,
                      time: format.dateTime(new Date(r.updatedAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    })}
                  </span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {cursor !== null && (
        <div className="mt-4 flex justify-center">
          <button type="button" className={secondaryButton} onClick={() => void fetchPage(cursor)}>
            {tc("common.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
