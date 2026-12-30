"use client";

import {
  ADMIN_PAGE_SIZE,
  COUNTIES,
  constituenciesOf,
  EXPORT_MAX_ROWS,
  INJURIES,
  YES_NO_UNKNOWN,
  type Paged,
  type Permission,
} from "@scci/shared";
import { Download, Plus, SlidersHorizontal, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select } from "@/components/ui/select";
import { getJson } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { DateField } from "../date-time-field";
import { Alert } from "../form";
import { Pagination } from "../pagination";
import { Badge, Card, ConfirmDialog, PageHeader, primaryButton, secondaryButton } from "../ui";
import { useCategories, useIncidentLabels } from "./data";

/** Incident list with filters (PRD-0009 §5.1, SPEC-0007 §9.2). Filters live in the URL. */

const FILTER_KEYS = [
  "from",
  "to",
  "county",
  "constituency",
  "typeId",
  "placeTypeId",
  "reportedToGarda",
  "injury",
  "racistConduct",
] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

interface Row {
  id: string;
  occurredOn: string;
  county: string;
  constituency: string;
  area: string | null;
  typeIds: string[];
  injury: string;
  reportedToGarda: string;
  createdBy: { id: string; name: string };
  updatedAt: string;
}

export function IncidentsPage({ permissions }: { permissions: readonly Permission[] }) {
  const t = useTranslations("incidents");
  const tc = useTranslations();
  const format = useFormatter();
  const labels = useIncidentLabels();
  const cats = useCategories();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Record<
    FilterKey,
    string
  >;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v) as [string, string][],
  ).toString();

  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const active = FILTER_KEYS.filter((k) => filters[k]).length;

  useEffect(() => {
    const qs = new URLSearchParams(query);
    qs.set("page", String(page));
    void getJson<Paged<Row>>(`/api/admin/incidents?${qs}`).then((res) => {
      if (!res.ok) return setFailed(true);
      setRows(res.data.items);
      setTotal(res.data.total);
    });
  }, [query, page]);

  const navigate = (next: Partial<Record<FilterKey, string>>, nextPage = 1) => {
    const qs = new URLSearchParams(query);
    for (const [k, v] of Object.entries(next)) {
      if (v) qs.set(k, v);
      else qs.delete(k);
    }
    if (nextPage > 1) qs.set("page", String(nextPage));
    router.replace(`${pathname}${qs.size ? `?${qs}` : ""}`, { scroll: false });
  };

  const all = { value: "", label: t("filters.all") };
  const enumFilter = (
    key: FilterKey,
    label: string,
    values: readonly string[],
    names: Record<string, string>,
  ) => (
    <Select
      fullWidth
      label={label}
      value={filters[key]}
      onValueChange={(v) => navigate({ [key]: v })}
      options={[all, ...values.map((v) => ({ value: v, label: names[v] ?? v }))]}
    />
  );

  return (
    <div>
      <PageHeader title={t("title")}>
        <div className="flex flex-wrap gap-2">
          {permissions.includes("incident:categories") && (
            <Link href="/incidents/categories" className={secondaryButton}>
              <Tags className="size-4" aria-hidden />
              {t("categories")}
            </Link>
          )}
          {permissions.includes("incident:export") && (
            <button type="button" className={secondaryButton} onClick={() => setExporting(true)}>
              <Download className="size-4" aria-hidden />
              {t("export")}
            </button>
          )}
          {permissions.includes("incident:write") && (
            <Link href="/incidents/new" className={primaryButton}>
              <Plus className="size-4" aria-hidden />
              {t("new")}
            </Link>
          )}
        </div>
      </PageHeader>

      <div className="mb-4">
        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          aria-expanded={showFilters}
          className={cn(secondaryButton, "sm:hidden")}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          {t("filters.toggle")}
          {active > 0 && <Badge tone="brand">{active}</Badge>}
        </button>
        <div
          className={cn(
            "mt-3 gap-3 sm:mt-0 sm:grid sm:grid-cols-2 lg:grid-cols-4",
            showFilters ? "grid" : "hidden",
          )}
        >
          <DateField
            label={t("filters.from")}
            value={filters.from}
            onChange={(v) => navigate({ from: v })}
            clearable
            max={filters.to || undefined}
          />
          <DateField
            label={t("filters.to")}
            value={filters.to}
            onChange={(v) => navigate({ to: v })}
            clearable
            min={filters.from || undefined}
          />
          <SearchableSelect
            label={t("fields.county")}
            value={filters.county}
            searchPlaceholder={tc("common.search")}
            noResults={tc("common.noResults")}
            onValueChange={(v) => navigate({ county: v, constituency: "" })}
            options={[all, ...COUNTIES.map((c) => ({ value: c, label: labels.counties[c] }))]}
          />
          <SearchableSelect
            label={t("fields.constituency")}
            value={filters.constituency}
            searchPlaceholder={tc("common.search")}
            noResults={tc("common.noResults")}
            disabled={!filters.county}
            placeholder={t("fields.chooseCountyFirst")}
            onValueChange={(v) => navigate({ constituency: v })}
            options={
              filters.county
                ? [all, ...constituenciesOf(filters.county).map((c) => ({ value: c.key, label: c.name }))]
                : []
            }
          />
          <Select
            fullWidth
            label={t("fields.types")}
            value={filters.typeId}
            onValueChange={(v) => navigate({ typeId: v })}
            options={[
              all,
              ...(cats.categories ?? [])
                .filter((c) => c.kind === "incident_type")
                .map((c) => ({ value: c.id, label: cats.nameOf(c) })),
            ]}
          />
          <Select
            fullWidth
            label={t("fields.placeType")}
            value={filters.placeTypeId}
            onValueChange={(v) => navigate({ placeTypeId: v })}
            options={[
              all,
              ...(cats.categories ?? [])
                .filter((c) => c.kind === "place_type")
                .map((c) => ({ value: c.id, label: cats.nameOf(c) })),
            ]}
          />
          {enumFilter("reportedToGarda", t("fields.reportedToGarda"), YES_NO_UNKNOWN, labels.reported)}
          {enumFilter("injury", t("fields.injury"), INJURIES, labels.injury)}
          {enumFilter("racistConduct", t("fields.racistConduct"), YES_NO_UNKNOWN, labels.yesNoUnknown)}
          {active > 0 && (
            <div className="flex items-end">
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50"
                onClick={() => router.replace(pathname, { scroll: false })}
              >
                {t("filters.clear")}
              </button>
            </div>
          )}
        </div>
      </div>

      {failed && <Alert>{tc("errors.generic")}</Alert>}
      {!rows && !failed && <p className="text-sm text-neutral-500">{tc("common.loading")}</p>}
      {rows && <p className="mb-3 text-sm text-neutral-600">{tc("common.totalItems", { total })}</p>}
      {rows && rows.length === 0 && (
        <Card>
          <p className="text-sm text-neutral-600">{t("empty")}</p>
        </Card>
      )}
      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/incidents/${r.id}`}
                className="block rounded-2xl border border-neutral-200 bg-white p-4 hover:border-brand-500 sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-semibold text-neutral-900">
                    {format.dateTime(new Date(`${r.occurredOn}T12:00:00Z`), {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    })}
                    <span className="mx-2 text-neutral-300">·</span>
                    {labels.counties[r.county as keyof typeof labels.counties] ?? r.county}
                    {r.area && <span className="font-normal text-neutral-600"> · {r.area}</span>}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {r.createdBy.name} · {format.dateTime(new Date(r.updatedAt), { dateStyle: "medium" })}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {r.typeIds.map((x) => (
                    <Badge key={x} tone="brand">
                      {cats.nameById(x)}
                    </Badge>
                  ))}
                </div>
                <p className="mt-2 text-sm text-neutral-600">
                  {t("rowInjury", { value: labels.injury[r.injury as keyof typeof labels.injury] })}
                  <span className="mx-2 text-neutral-300">|</span>
                  {labels.reported[r.reportedToGarda as keyof typeof labels.reported]}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        pageSize={ADMIN_PAGE_SIZE}
        total={total}
        onPageChange={(p) => navigate({}, p)}
      />

      <ConfirmDialog
        open={exporting}
        onOpenChange={setExporting}
        message={total > EXPORT_MAX_ROWS ? t("exportTooLarge") : t("exportConfirm", { count: total })}
        onConfirm={async () => {
          if (total > EXPORT_MAX_ROWS) return;
          // A same-origin download link sends the session cookie; the API answers with an attachment.
          const link = document.createElement("a");
          link.href = `/api/admin/incidents/export${query ? `?${query}` : ""}`;
          link.download = "";
          document.body.append(link);
          link.click();
          link.remove();
        }}
      />
    </div>
  );
}
