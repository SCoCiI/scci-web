"use client";

import { COUNTY_NAMES_EN, type County, type RecordsBy, type RecordsStats } from "@scci/shared";
import { ArrowDownUp } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useState } from "react";
import { Select } from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { colorClasses, NO_DATA_COLOR } from "@/lib/data/color-scale";
import {
  areaRows,
  parseView,
  tableRows,
  viewQuery,
  type AreaRow,
  type RecordsView,
  type SortOrder,
} from "@/lib/data/records";
import { GEO } from "@/lib/data/geo-files";
import type { MapLabels } from "./area-map";

/** The "Our records" tab (PRD-0010 §3, SPEC-0008 §8). Numbers come live from the API. */

const AreaMap = dynamic(() => import("./area-map"), {
  ssr: false,
  // Same shape as the map (FRAME_ASPECT), so nothing moves when it arrives.
  loading: () => <div className="aspect-[1000/1231] w-full rounded-2xl bg-[#d5e7ee]" />,
});

export function RecordsTab() {
  const t = useTranslations("data");
  const tc = useTranslations("counties");
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = parseView(params);
  const tableId = useId();

  // The last numbers stay on screen while new ones load (SPEC-0008 §8.9).
  const [shown, setShown] = useState<RecordsStats | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [order, setOrder] = useState<SortOrder>("count");
  const request = `${view.year}|${view.by}|${attempt}`;
  const load = failed === request ? "error" : loaded === request ? "ok" : "loading";

  useEffect(() => {
    const controller = new AbortController();
    const q = new URLSearchParams({ year: String(view.year), by: view.by });
    fetch(`/api/public/records/stats?${q}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setShown((await res.json()) as RecordsStats);
        setLoaded(request);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          console.warn("Records statistics failed to load", err);
          setFailed(request);
        }
      });
    return () => controller.abort();
  }, [view.year, view.by, request]);

  const go = (next: Partial<RecordsView>) =>
    router.replace(`${pathname}?${viewQuery({ ...view, ...next })}`, { scroll: false });

  // Numbers of the view on screen: the loaded ones if they match, otherwise none yet.
  const stats = shown && shown.by === view.by ? shown : null;
  const counts = stats?.counts ?? {};
  const rows = useMemo(
    () =>
      areaRows(
        view.by,
        counts,
        (k) => tc(k as County),
        (k) => COUNTY_NAMES_EN[k as County] ?? k,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.by, stats, tc],
  );
  const max = Math.max(0, ...rows.map((r) => r.count));
  const classes = useMemo(() => colorClasses(max), [max]);
  const table = tableRows(rows, order, locale);
  const total = stats?.total ?? 0;
  const years = [...(stats?.years ?? shown?.years ?? [])].reverse();

  const countText = (n: number) => t("count", { count: n });
  const labels: MapLabels = useMemo(
    () => ({
      region: t("map.region"),
      seeTable: t("map.seeTable"),
      zoomIn: t("map.zoomIn"),
      zoomOut: t("map.zoomOut"),
      dublin: t("map.dublin"),
      ireland: t("map.ireland"),
      wheelHint: t(
        /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "") ? "map.wheelHintMac" : "map.wheelHint",
      ),
      touchHint: t("map.touchHint"),
      areaLabel: (row: AreaRow) =>
        `${row.name}${row.english ? ` (${row.english})` : ""}: ${row.count > 0 ? countText(row.count) : t("noData")}`,
      attribution: `${t("map.boundaries")}: <a href="https://www.tailte.ie/" target="_blank" rel="noopener">Tailte Éireann</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)`,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );

  const yearText = view.year === "all" ? t("allYears") : t("yearLabel", { year: String(view.year) });
  const caption = t(view.by === "county" ? "table.captionCounty" : "table.captionConstituency", {
    period: yearText,
  });

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={t("year")}
          value={String(view.year)}
          onValueChange={(v) => go({ year: v === "all" ? "all" : Number(v) })}
          options={[
            ...(years.length ? years : [view.year])
              .filter((y) => y !== "all")
              .map((y) => ({
                value: String(y),
                label: format.number(Number(y), { useGrouping: false }),
              })),
            { value: "all", label: t("allYears") },
          ]}
        />
        <div role="group" aria-label={t("byLabel")} className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700" aria-hidden>
            {t("byLabel")}
          </span>
          <div className="inline-flex rounded-xl border border-neutral-300 bg-white p-1">
            {(["county", "constituency"] as RecordsBy[]).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={view.by === b}
                onClick={() => go({ by: b })}
                className={cn(
                  "min-h-9 rounded-lg px-4 text-[15px] font-medium transition",
                  view.by === b ? "bg-brand-700 text-white" : "text-neutral-700 hover:bg-brand-50",
                )}
              >
                {t(`by.${b}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 min-h-8" aria-live="polite">
        {load === "error" ? (
          <p className="flex flex-wrap items-center gap-3 text-neutral-700">
            {t("error")}
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="min-h-10 rounded-full border border-brand-500 px-4 text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              {t("retry")}
            </button>
          </p>
        ) : !stats ? (
          <p className="text-neutral-500">{t("loading")}</p>
        ) : total === 0 ? (
          <p className="text-xl font-semibold text-neutral-700">{t("noData")}</p>
        ) : (
          <p className="text-xl font-semibold text-brand-900">
            {view.year === "all" ? t("totalAll", { total }) : t("total", { total, year: String(view.year) })}
          </p>
        )}
      </div>

      {/* Portrait map; on wide screens the table sits beside it. */}
      <div className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
        <div className="w-full max-w-lg">
          <AreaMap
            locale={locale}
            geo={view.by === "county" ? GEO.counties : GEO.constituencies}
            rows={rows}
            classes={classes}
            labels={labels}
            tableId={tableId}
          />
          <Legend classes={classes} noData={t("noData")} title={t("legend")} />
        </div>

        <div>
          {stats && total === 0 ? (
            <p id={tableId} className="text-neutral-600">
              {t("noData")}
            </p>
          ) : (
            <table id={tableId} className="w-full max-w-xl border-collapse text-start">
              <caption className="mb-3 text-start text-lg font-semibold text-brand-900">{caption}</caption>
              <thead>
                <tr className="border-b border-neutral-300 text-sm text-neutral-600">
                  <th
                    scope="col"
                    aria-sort={order === "name" ? "ascending" : "none"}
                    className="py-2 text-start font-medium"
                  >
                    <button
                      type="button"
                      onClick={() => setOrder("name")}
                      className="inline-flex min-h-10 items-center gap-1 hover:text-brand-700"
                    >
                      {t(view.by === "county" ? "table.county" : "table.constituency")}
                      <ArrowDownUp className="size-3.5" aria-hidden />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={order === "count" ? "descending" : "none"}
                    className="py-2 text-end font-medium"
                  >
                    <button
                      type="button"
                      onClick={() => setOrder("count")}
                      className="inline-flex min-h-10 items-center gap-1 hover:text-brand-700"
                    >
                      {t("table.count")}
                      <ArrowDownUp className="size-3.5" aria-hidden />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.key} className="border-b border-neutral-100">
                    <td className="py-2.5 text-neutral-800">
                      {r.name}
                      {r.english && <span className="ms-2 text-sm text-neutral-500">{r.english}</span>}
                    </td>
                    <td className="py-2.5 text-end font-medium text-neutral-900 tabular-nums">
                      {format.number(r.count)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function Legend({
  classes,
  noData,
  title,
}: {
  classes: ReturnType<typeof colorClasses>;
  noData: string;
  title: string;
}) {
  const format = useFormatter();
  const range = (c: (typeof classes)[number]) =>
    c.max === null
      ? `${format.number(c.min)}+`
      : c.min === c.max
        ? format.number(c.min)
        : `${format.number(c.min)}–${format.number(c.max)}`;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-700">
      <span className="font-medium">{title}</span>
      {classes.map((c) => (
        <span key={c.min} className="inline-flex items-center gap-1.5">
          <span className="size-4 rounded" style={{ background: c.color }} aria-hidden />
          {range(c)}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="size-4 rounded" style={{ background: NO_DATA_COLOR }} aria-hidden />
        {noData}
      </span>
    </div>
  );
}
