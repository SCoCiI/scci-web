"use client";

import {
  COUNTIES,
  CRIME_CATEGORY_KEYS,
  DISCRIMINATION_ACTION_KEYS,
  DISCRIMINATION_SETTING_KEYS,
  ETHNICITY_KEYS,
  GARDA_DIVISION_KEYS,
  COUNTY_NAMES_EN,
  type County,
  type CrimeCategory,
  type CsoView,
  type GardaDivision,
} from "@scci/shared";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useId, useMemo, type ReactNode } from "react";
import { Select } from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { quantileClasses } from "@/lib/data/color-scale";
import type { CsoSections } from "@/lib/data/cso";
import { GEO } from "@/lib/data/geo-files";
import {
  divisionEnglish,
  divisionName,
  divisionYear,
  parsePublicView,
  sortDesc,
  type PublicView,
} from "@/lib/data/public-view";
import type { AreaRow } from "@/lib/data/records";
import type { MapLabels } from "./area-map";
import { ACCENT, BarChart, DataTable, MUTED } from "./charts/bar-chart";
import { LineChart } from "./charts/line-chart";
import { Legend } from "./legend";

/** The "Public data" tab: CSO statistics (PRD-0012, SPEC-0009 §8). */

const AreaMap = dynamic(() => import("./area-map"), {
  ssr: false,
  loading: () => <div className="aspect-[1000/1231] w-full rounded-2xl bg-[#d5e7ee]" />,
});

const CSO_TABLE = (code: string) => `https://data.cso.ie/table/${code}`;

export type StatisticsTab = "discrimination" | "crime" | "population";

/**
 * One tab of the official statistics page (SPEC-0009 §8): discrimination, crime (national trend and
 * Garda divisions under one choice of offence), or the Asian population. `sections` holds the CSO
 * sections the tab needs.
 */
export function StatisticsTabContent({
  tab,
  sections,
  rtl,
}: {
  tab: StatisticsTab;
  sections: Partial<CsoSections>;
  rtl: boolean;
}) {
  const t = useTranslations("data.public");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = parsePublicView(params);

  const go = (next: Partial<PublicView>) => {
    const q = new URLSearchParams(params);
    const merged = { ...view, ...next };
    if (merged.crime === "all") q.delete("crime");
    else q.set("crime", merged.crime);
    if (merged.year === null) q.delete("year");
    else q.set("year", String(merged.year));
    const query = q.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });
  const fetched = Object.values(sections)
    .map((s) => s?.fetchedAt)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);

  return (
    <div className="space-y-14">
      {tab === "discrimination" && (
        <Section title={t("discrimination.title")} view="discrimination" sections={sections} date={date}>
          {sections.discrimination && <Discrimination data={sections.discrimination.data} rtl={rtl} />}
        </Section>
      )}

      {tab === "crime" && (
        <>
          <div className="max-w-3xl space-y-3 text-neutral-700">
            <p>{t("caveatEthnicity")}</p>
            <p>{t("caveatReported")}</p>
            <div className="flex pt-2">
              <CategorySelect value={view.crime} onChange={(crime) => go({ crime })} />
            </div>
          </div>
          <Section title={t("crime.title")} view="crime-trend" sections={sections} date={date}>
            {sections["crime-trend"] && <CrimeTrend data={sections["crime-trend"].data} crime={view.crime} />}
          </Section>
          <Section title={t("divisions.title")} view="crime-divisions" sections={sections} date={date}>
            {sections["crime-divisions"] && (
              <Divisions data={sections["crime-divisions"].data} view={view} go={go} />
            )}
          </Section>
        </>
      )}

      {tab === "population" && (
        <Section title={t("population.title")} view="asian-population" sections={sections} date={date}>
          {sections["asian-population"] && <Population data={sections["asian-population"].data} />}
        </Section>
      )}

      <p className="max-w-3xl border-t border-neutral-200 pt-6 text-sm text-neutral-600">
        {t.rich("licence", {
          date: fetched ? date(fetched) : "–",
          cso: (chunks) => (
            <a href="https://www.cso.ie/" target="_blank" rel="noopener" className="underline">
              {chunks}
            </a>
          ),
          licence: (chunks) => (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener"
              className="underline"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
    </div>
  );
}

function Section({
  title,
  view,
  sections,
  date,
  children,
}: {
  title: string;
  view: CsoView;
  sections: Partial<CsoSections>;
  date: (iso: string) => string;
  children: ReactNode;
}) {
  const t = useTranslations("data.public");
  const section = sections[view];
  return (
    <section>
      <h2 className="text-2xl font-bold text-brand-900">{title}</h2>
      {section ? (
        <>
          {children}
          <p className="mt-4 text-xs text-neutral-500">
            {t("source")}{" "}
            {section.tables.map((code, i) => (
              <span key={code}>
                {i > 0 && ", "}
                <a href={CSO_TABLE(code)} target="_blank" rel="noopener" className="underline">
                  {code}
                </a>
              </span>
            ))}{" "}
            · {t("updated", { date: date(section.sourceUpdated) })}
          </p>
        </>
      ) : (
        <p className="mt-3 text-neutral-600">{t("unavailable")}</p>
      )}
    </section>
  );
}

function Discrimination({
  data,
  rtl,
}: {
  data: NonNullable<CsoSections["discrimination"]>["data"];
  rtl: boolean;
}) {
  const t = useTranslations("data.public");
  const format = useFormatter();
  const year = data.years.at(-1);
  const y = year === undefined ? undefined : data.byYear[String(year)];
  if (!y || year === undefined) return null;
  const percent = (v: number) => format.number(v / 100, { style: "percent" });
  const pair = [
    { key: "asian", label: t("series.asian"), color: ACCENT },
    { key: "all", label: t("series.all"), color: MUTED },
  ];

  const overall = sortDesc(
    ETHNICITY_KEYS.map((k) => ({ key: k, v: y.overall[k] ?? null })),
    (r) => r.v,
    (r) => r.key === "all",
  ).map((r) => ({
    key: r.key,
    label: t(`ethnicity.${r.key}`),
    values: { v: r.v },
    color: r.key === "asian" ? ACCENT : MUTED,
  }));
  const settings = sortDesc(DISCRIMINATION_SETTING_KEYS, (k) => y.settings[k].asian).map((k) => ({
    key: k,
    label: t(`setting.${k}`),
    values: { asian: y.settings[k].asian, all: y.settings[k].all },
  }));
  const actions = sortDesc(DISCRIMINATION_ACTION_KEYS, (k) => y.actions[k].asian).map((k) => ({
    key: k,
    label: t(`action.${k}`),
    values: { asian: y.actions[k].asian, all: y.actions[k].all },
  }));
  const common = { format: percent, tableToggle: t("showTable"), rtl };

  return (
    <div className="mt-3 space-y-10">
      <div>
        <h3 className="text-lg font-semibold text-neutral-900">{t("discrimination.overallTitle")}</h3>
        <p className="mt-1 max-w-3xl text-neutral-700">{t("discrimination.lead", { year: String(year) })}</p>
        <BarChart
          {...common}
          label={t("discrimination.overallTitle")}
          series={[{ key: "v", label: t("discrimination.share"), color: MUTED }]}
          groups={overall}
          groupHeader={t("discrimination.ethnicityHeader")}
        />
        <p className="mt-2 max-w-3xl text-sm text-neutral-600">{t("discrimination.asianNote")}</p>
      </div>
      <div>
        <h3 className="text-lg font-semibold text-neutral-900">{t("discrimination.settingsTitle")}</h3>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t("discrimination.settingsBase")}</p>
        <BarChart
          {...common}
          label={t("discrimination.settingsTitle")}
          series={pair}
          groups={settings}
          groupHeader={t("discrimination.settingHeader")}
        />
      </div>
      <div>
        <h3 className="text-lg font-semibold text-neutral-900">{t("discrimination.actionsTitle")}</h3>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t("discrimination.actionsBase")}</p>
        <BarChart
          {...common}
          label={t("discrimination.actionsTitle")}
          series={pair}
          groups={actions}
          groupHeader={t("discrimination.actionHeader")}
        />
      </div>
    </div>
  );
}

function CategorySelect({ value, onChange }: { value: CrimeCategory; onChange: (c: CrimeCategory) => void }) {
  const t = useTranslations("data.public.crime");
  return (
    <Select
      label={t("category")}
      value={value}
      onValueChange={(v) => onChange(v as CrimeCategory)}
      options={CRIME_CATEGORY_KEYS.map((k) => ({ value: k, label: t(`categories.${k}`) }))}
    />
  );
}

function CrimeTrend({
  data,
  crime,
}: {
  data: NonNullable<CsoSections["crime-trend"]>["data"];
  crime: CrimeCategory;
}) {
  const t = useTranslations("data.public");
  const format = useFormatter();
  const points = data.series[crime] ?? [];
  const last = points.at(-1);
  const partial = (quarters: number) => t("crime.partial", { quarters });
  return (
    <div className="mt-3">
      <p className="max-w-3xl text-neutral-700">{t("crime.lead")}</p>
      <LineChart
        label={`${t("crime.title")}: ${t(`crime.categories.${crime}`)}`}
        points={points}
        format={(v) => format.number(v)}
        partial={partial}
      />
      {last && last.quarters < 4 && (
        <p className="mt-2 text-sm text-neutral-600">
          {t("crime.partialNote", { year: String(last.year), quarters: last.quarters })}
        </p>
      )}
      <DataTable
        toggle={t("showTable")}
        head={[t("crime.yearHeader"), t("crime.countHeader")]}
        rows={[...points]
          .reverse()
          .map((p) => [
            p.quarters < 4 ? `${p.year} (${partial(p.quarters)})` : String(p.year),
            format.number(p.value),
          ])}
      />
    </div>
  );
}

function useMapLabels(region: string, attribution: string): MapLabels {
  const t = useTranslations("data");
  const format = useFormatter();
  return useMemo(
    () => ({
      region,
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
        `${row.name}${row.english && row.english !== row.name ? ` (${row.english})` : ""}: ${format.number(row.count)}`,
      attribution,
    }),
    [region, attribution, t, format],
  );
}

function Divisions({
  data,
  view,
  go,
}: {
  data: NonNullable<CsoSections["crime-divisions"]>["data"];
  view: PublicView;
  go: (next: Partial<PublicView>) => void;
}) {
  const t = useTranslations("data.public");
  const td = useTranslations("data");
  const tc = useTranslations("counties");
  const tg = useTranslations("garda");
  const format = useFormatter();
  const locale = useLocale();
  const tableId = useId();
  const year = divisionYear(data, view.year);
  const labels = useMapLabels(
    t("divisions.region"),
    `${td("map.boundaries")}: <a href="https://www.cso.ie/" target="_blank" rel="noopener">CSO</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)`,
  );
  const rows: AreaRow[] = useMemo(
    () =>
      GARDA_DIVISION_KEYS.map((k: GardaDivision) => ({
        key: k,
        name: divisionName(
          k,
          (c) => tc(c),
          (d) => tg(d),
        ),
        english: divisionEnglish(k),
        count: year?.values[view.crime]?.[k] ?? 0,
      })),
    [year, view.crime, tc, tg],
  );
  const classes = useMemo(() => quantileClasses(rows.map((r) => r.count)), [rows]);
  if (!year) return null;
  const yearText = (y: { year: number; quarters: number }) =>
    y.quarters < 4
      ? t("divisions.partialYear", { year: String(y.year), quarters: y.quarters })
      : String(y.year);

  return (
    <div className="mt-3">
      <p className="max-w-3xl text-neutral-700">{t("divisions.lead")}</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Select
          label={td("year")}
          value={String(year.year)}
          onValueChange={(v) => go({ year: Number(v) })}
          options={[...data.years].reverse().map((y) => ({ value: String(y.year), label: yearText(y) }))}
        />
      </div>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
        <div className="w-full max-w-lg">
          <AreaMap
            locale={locale}
            geo={GEO.gardaDivisions}
            rows={rows}
            classes={classes}
            labels={labels}
            tableId={tableId}
          />
          <Legend
            classes={classes}
            noData={rows.some((r) => r.count === 0) ? td("noData") : undefined}
            title={t("divisions.legend")}
          />
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-neutral-600">
            <li>{t("divisions.approx")}</li>
            <li>{t("divisions.gap")}</li>
            <li>{t("divisions.noRate")}</li>
          </ul>
        </div>
        <AreaTable
          id={tableId}
          caption={t("divisions.caption", {
            year: yearText(year),
            category: t(`crime.categories.${view.crime}`),
          })}
          areaHeader={t("divisions.divisionHeader")}
          valueHeader={t("crime.countHeader")}
          rows={sortDesc(rows, (r) => r.count).map((r) => ({ ...r, cells: [format.number(r.count)] }))}
        />
      </div>
    </div>
  );
}

function Population({ data }: { data: NonNullable<CsoSections["asian-population"]>["data"] }) {
  const t = useTranslations("data.public");
  const td = useTranslations("data");
  const tc = useTranslations("counties");
  const format = useFormatter();
  const locale = useLocale();
  const tableId = useId();
  const labels = useMapLabels(
    t("population.region"),
    `${td("map.boundaries")}: <a href="https://www.tailte.ie/" target="_blank" rel="noopener">Tailte Éireann</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)`,
  );
  const rows: AreaRow[] = useMemo(
    () =>
      COUNTIES.map((c: County) => ({
        key: c,
        name: tc(c),
        english: COUNTY_NAMES_EN[c],
        count: data.counties[c]?.asian ?? 0,
      })),
    [data, tc],
  );
  const classes = useMemo(() => quantileClasses(rows.map((r) => r.count)), [rows]);
  const share = (c: County) => {
    const x = data.counties[c];
    return x && x.total
      ? format.number(x.asian / x.total, { style: "percent", maximumFractionDigits: 1 })
      : "–";
  };

  return (
    <div className="mt-3">
      <p className="max-w-3xl text-neutral-700">
        {t("population.national", {
          year: String(data.year),
          asian: format.number(data.asianTotal),
          chinese: format.number(data.chinese),
        })}
      </p>
      <p className="mt-1 max-w-3xl text-sm text-neutral-600">{t("population.note")}</p>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
        <div className="w-full max-w-lg">
          <AreaMap
            locale={locale}
            geo={GEO.counties}
            rows={rows}
            classes={classes}
            labels={labels}
            tableId={tableId}
          />
          <Legend classes={classes} title={t("population.legend")} />
        </div>
        <AreaTable
          id={tableId}
          caption={t("population.caption", { year: String(data.year) })}
          areaHeader={td("table.county")}
          valueHeader={t("population.asianHeader")}
          extraHeader={t("population.shareHeader")}
          rows={sortDesc(rows, (r) => r.count).map((r) => ({
            ...r,
            cells: [format.number(r.count), share(r.key as County)],
          }))}
        />
      </div>
    </div>
  );
}

function AreaTable({
  id,
  caption,
  areaHeader,
  valueHeader,
  extraHeader,
  rows,
}: {
  id: string;
  caption: string;
  areaHeader: string;
  valueHeader: string;
  extraHeader?: string;
  rows: (AreaRow & { cells: string[] })[];
}) {
  return (
    <table id={id} className="w-full max-w-xl border-collapse text-start">
      <caption className="mb-3 text-start text-lg font-semibold text-brand-900">{caption}</caption>
      <thead>
        <tr className="border-b border-neutral-300 text-sm text-neutral-600">
          <th scope="col" className="py-2 text-start font-medium">
            {areaHeader}
          </th>
          <th scope="col" className="py-2 text-end font-medium">
            {valueHeader}
          </th>
          {extraHeader && (
            <th scope="col" className="py-2 text-end font-medium">
              {extraHeader}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-neutral-100">
            <th scope="row" className="py-2.5 text-start font-normal text-neutral-800">
              {r.name}
              {r.english && r.english !== r.name && (
                <span className="ms-2 text-sm text-neutral-500">{r.english}</span>
              )}
            </th>
            {r.cells.map((c, i) => (
              <td key={i} className="py-2.5 text-end font-medium text-neutral-900 tabular-nums">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
