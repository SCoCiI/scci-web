"use client";

import {
  AGE_BANDS,
  AREA_MAX,
  COUNTIES,
  constituenciesOf,
  GENDERS,
  INJURIES,
  incidentInputSchema,
  irishToday,
  MAX_SOURCE_LINKS,
  MAX_VICTIMS,
  NARRATIVE_MAX,
  PERPETRATOR_AGES,
  PERPETRATOR_COUNTS,
  TIMES_OF_DAY,
  YES_NO_UNKNOWN,
} from "@scci/shared";
import { ExternalLink, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select } from "@/components/ui/select";
import { errorKey, getJson, postJson, sendJson } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { DateField } from "../date-time-field";
import { Alert, SubmitButton } from "../form";
import { useToast } from "../toast";
import { Card, PageHeader, secondaryButton } from "../ui";
import { ELECTORAL_COMMISSION_LOOKUP, useCategories, useIncidentLabels, type IncidentDetail } from "./data";

/** Recording and editing an incident (PRD-0009 §5.2, SPEC-0007 §9.3). Mobile first. */

interface FormState {
  occurredOn: string;
  timeOfDay: string;
  county: string;
  constituency: string;
  area: string;
  placeTypeId: string;
  sourceId: string;
  typeIds: string[];
  racistConduct: string;
  injury: string;
  reportedToGarda: string;
  perpetratorCount: string;
  perpetratorAge: string;
  victims: { ageBand: string; gender: string }[];
  /** One link per line. */
  sourceLinks: string;
  narrative: string;
}

const EMPTY: FormState = {
  occurredOn: "",
  timeOfDay: "unknown",
  county: "",
  constituency: "",
  area: "",
  placeTypeId: "",
  sourceId: "",
  typeIds: [],
  racistConduct: "",
  injury: "",
  reportedToGarda: "",
  perpetratorCount: "",
  perpetratorAge: "",
  victims: [{ ageBand: "", gender: "" }],
  sourceLinks: "",
  narrative: "",
};

const fromDetail = (d: IncidentDetail): FormState => ({
  occurredOn: d.occurredOn,
  timeOfDay: d.timeOfDay,
  county: d.county,
  constituency: d.constituency,
  area: d.area ?? "",
  placeTypeId: d.placeTypeId,
  sourceId: d.sourceId,
  typeIds: d.typeIds,
  racistConduct: d.racistConduct,
  injury: d.injury,
  reportedToGarda: d.reportedToGarda,
  perpetratorCount: d.perpetratorCount,
  perpetratorAge: d.perpetratorAge,
  victims: d.victims,
  sourceLinks: d.sourceLinks.join("\n"),
  narrative: d.narrative,
});

const toInput = (f: FormState) => ({
  ...f,
  sourceLinks: f.sourceLinks
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean),
});

const inputClass =
  "block min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-4 text-[15px] text-neutral-900 hover:border-brand-500 focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500";
const textareaClass =
  "block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-[15px] leading-relaxed text-neutral-900 hover:border-brand-500 focus-visible:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 aria-[invalid=true]:border-red-500";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-red-700">{message}</p> : null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-4 text-lg font-bold text-brand-900">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function IncidentForm({ id }: { id?: string }) {
  const t = useTranslations("incidents");
  const tc = useTranslations();
  const labels = useIncidentLabels();
  const cats = useCategories();
  const router = useRouter();
  const toast = useToast();
  const narrativeId = useId();
  const linksId = useId();
  const areaId = useId();

  const [initial, setInitial] = useState<FormState | null>(id ? null : EMPTY);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [version, setVersion] = useState(0);
  /** Categories this record already had, which stay selectable even if deactivated. */
  const [kept, setKept] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [areas, setAreas] = useState<string[]>([]);
  const [areaFocused, setAreaFocused] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!id) return;
    void getJson<IncidentDetail>(`/api/admin/incidents/${id}`).then((res) => {
      if (!res.ok) return setNotFound(true);
      const f = fromDetail(res.data);
      setInitial(f);
      setForm(f);
      setVersion(res.data.version);
      setKept([res.data.placeTypeId, res.data.sourceId, ...res.data.typeIds]);
    });
  }, [id]);

  useEffect(() => {
    if (!form.county) return;
    void getJson<{ items: string[] }>(`/api/admin/incidents/areas?county=${form.county}`).then(
      (res) => res.ok && setAreas(res.data.items),
    );
  }, [form.county]);

  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const constituencies = useMemo(() => (form.county ? constituenciesOf(form.county) : []), [form.county]);
  const chooseCounty = (county: string) => {
    const options = constituenciesOf(county);
    // A county with one constituency needs no choice.
    setForm((f) => ({
      ...f,
      county,
      constituency: options.length === 1 ? options[0]!.key : "",
    }));
    setErrors((e) => ({ ...e, county: "", constituency: "" }));
  };

  const enumOptions = <T extends string>(values: readonly T[], names: Record<T, string>) =>
    values.map((v) => ({ value: v, label: names[v] }));
  const categoryOptions = (kind: "place_type" | "source") =>
    cats.optionsOf(kind, kept).map((c) => ({
      value: c.id,
      label: c.active ? cats.nameOf(c) : `${cats.nameOf(c)}（${t("inactive")}）`,
    }));

  const messageFor = (path: string, code: string, message: string) => {
    if (path === "occurredOn" && message === "in the future") return t("errors.futureDate");
    if (path === "constituency" && message === "not in this county") return t("errors.constituency");
    if (path.startsWith("sourceLinks")) return t("errors.link");
    if (code === "too_big" && path === "narrative") return t("errors.tooLong");
    return t("errors.required");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    const parsed = incidentInputSchema.safeParse(toInput(form));
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0] === "sourceLinks" ? "sourceLinks" : issue.path.join(".");
        next[path] ??= messageFor(path, issue.code, issue.message);
      }
      setErrors(next);
      setAlert(t("errors.invalid"));
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
      );
      return;
    }
    setBusy(true);
    const res = id
      ? await sendJson<IncidentDetail>("PUT", `/api/admin/incidents/${id}`, { ...parsed.data, version })
      : await postJson<IncidentDetail>("/api/admin/incidents", parsed.data);
    setBusy(false);
    if (!res.ok) {
      if (res.code === "INVALID_CATEGORY" && typeof res.error?.message === "string") {
        setErrors({ [res.error.message]: tc("errors.INVALID_CATEGORY") });
      }
      return setAlert(res.code === "INCIDENT_CONFLICT" ? t("conflict") : tc(`errors.${errorKey(res.code)}`));
    }
    // Saved: nothing left to warn about when leaving.
    setInitial(form);
    toast(id ? t("saved") : t("created"));
    router.push(`/incidents/${res.data.id}`);
  };

  const cancelHref = id ? `/incidents/${id}` : "/incidents";

  if (notFound) {
    return (
      <div className="space-y-4">
        <Alert>{t("notFound")}</Alert>
        <Link href="/incidents" className={secondaryButton}>
          {t("back")}
        </Link>
      </div>
    );
  }
  if (!initial || !cats.categories) return <p className="text-sm text-neutral-500">{tc("common.loading")}</p>;

  const err = (key: string) => errors[key] || undefined;
  const areaMatches = areas
    .filter((a) => a !== form.area && a.toLowerCase().includes(form.area.trim().toLowerCase()))
    .slice(0, 8);

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-5 pb-24">
      <PageHeader title={id ? t("editTitle") : t("newTitle")} />
      {/* The "check the marked fields" note goes once every marked field is fixed. */}
      {alert && (alert !== t("errors.invalid") || Object.values(errors).some(Boolean)) && (
        <Alert>{alert}</Alert>
      )}

      <Section title={t("sections.when")}>
        <div className="space-y-1.5">
          <DateField
            label={t("fields.occurredOn")}
            value={form.occurredOn}
            onChange={(v) => set("occurredOn", v)}
            max={irishToday()}
            invalid={Boolean(err("occurredOn"))}
          />
          <FieldError message={err("occurredOn")} />
          <p className="text-xs text-neutral-500">{t("fields.occurredOnHint")}</p>
        </div>
        <Select
          fullWidth
          label={t("fields.timeOfDay")}
          value={form.timeOfDay}
          onValueChange={(v) => set("timeOfDay", v)}
          options={enumOptions(TIMES_OF_DAY, labels.timeOfDay)}
        />
        <div className="space-y-1.5">
          <SearchableSelect
            label={t("fields.county")}
            value={form.county}
            placeholder={t("fields.choose")}
            searchPlaceholder={tc("common.search")}
            noResults={tc("common.noResults")}
            onValueChange={chooseCounty}
            invalid={Boolean(err("county"))}
            options={COUNTIES.map((c) => ({ value: c, label: labels.counties[c] }))}
          />
          <FieldError message={err("county")} />
        </div>
        <div className="space-y-1.5">
          <SearchableSelect
            label={t("fields.constituency")}
            value={form.constituency}
            searchPlaceholder={tc("common.search")}
            noResults={tc("common.noResults")}
            placeholder={form.county ? t("fields.choose") : t("fields.chooseCountyFirst")}
            disabled={!form.county}
            onValueChange={(v) => set("constituency", v)}
            invalid={Boolean(err("constituency"))}
            options={constituencies.map((c) => ({ value: c.key, label: c.name }))}
          />
          <FieldError message={err("constituency")} />
          <p className="text-xs text-neutral-500">
            {t("fields.constituencyHint")}{" "}
            <a
              href={ELECTORAL_COMMISSION_LOOKUP}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
            >
              {t("fields.lookUp")}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={areaId} className="block text-sm font-medium text-neutral-700">
            {t("fields.area")}
          </label>
          <input
            id={areaId}
            value={form.area}
            maxLength={AREA_MAX}
            autoComplete="off"
            onChange={(e) => set("area", e.target.value)}
            onFocus={() => setAreaFocused(true)}
            onBlur={() => setTimeout(() => setAreaFocused(false), 150)}
            className={inputClass}
          />
          {areaFocused && areaMatches.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {areaMatches.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => set("area", a)}
                  className="rounded-full border border-neutral-300 bg-white px-3 py-1 text-sm text-neutral-700 hover:border-brand-500 hover:text-brand-700"
                >
                  {a}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-neutral-500">{t("fields.areaHint")}</p>
        </div>
        <div className="space-y-1.5">
          <Select
            fullWidth
            label={t("fields.placeType")}
            value={form.placeTypeId}
            placeholder={t("fields.choose")}
            onValueChange={(v) => set("placeTypeId", v)}
            invalid={Boolean(err("placeTypeId"))}
            options={categoryOptions("place_type")}
          />
          <FieldError message={err("placeTypeId")} />
        </div>
      </Section>

      <Section title={t("sections.what")}>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm font-medium text-neutral-700">{t("fields.types")}</legend>
          <div className="flex flex-wrap gap-2" aria-invalid={Boolean(err("typeIds")) || undefined}>
            {cats.optionsOf("incident_type", kept).map((c) => {
              const on = form.typeIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set("typeIds", on ? form.typeIds.filter((x) => x !== c.id) : [...form.typeIds, c.id])
                  }
                  className={cn(
                    "min-h-10 rounded-full border px-3.5 text-sm transition",
                    on
                      ? "border-brand-700 bg-brand-700 text-white"
                      : "border-neutral-300 bg-white text-neutral-700 hover:border-brand-500",
                    err("typeIds") && !on && "border-red-400",
                  )}
                >
                  {cats.nameOf(c)}
                  {!c.active && ` (${t("inactive")})`}
                </button>
              );
            })}
          </div>
          <FieldError message={err("typeIds")} />
          <p className="text-xs text-neutral-500">{t("fields.typesHint")}</p>
        </fieldset>
        {(
          [
            ["racistConduct", YES_NO_UNKNOWN, labels.yesNoUnknown, t("fields.racistConductHint")],
            ["injury", INJURIES, labels.injury, undefined],
            ["reportedToGarda", YES_NO_UNKNOWN, labels.reported, undefined],
          ] as const
        ).map(([key, values, names, hint]) => (
          <div key={key} className="space-y-1.5">
            <Select
              fullWidth
              label={t(`fields.${key}`)}
              value={form[key]}
              placeholder={t("fields.choose")}
              onValueChange={(v) => set(key, v)}
              invalid={Boolean(err(key))}
              options={enumOptions(values, names as Record<string, string>)}
            />
            <FieldError message={err(key)} />
            {hint && <p className="text-xs text-neutral-500">{hint}</p>}
          </div>
        ))}
      </Section>

      <Section title={t("sections.who")}>
        <fieldset className="space-y-3 sm:col-span-2">
          <legend className="text-sm font-medium text-neutral-700">{t("fields.victims")}</legend>
          {form.victims.map((v, i) => (
            <div key={i} className="rounded-xl bg-neutral-50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-700">
                  {t("fields.victimN", { n: i + 1 })}
                </span>
                {form.victims.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        "victims",
                        form.victims.filter((_, j) => j !== i),
                      )
                    }
                    aria-label={t("fields.removeVictim", { n: i + 1 })}
                    className="inline-flex size-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["ageBand", AGE_BANDS, labels.ageBand],
                    ["gender", GENDERS, labels.gender],
                  ] as const
                ).map(([key, values, names]) => (
                  <div key={key} className="space-y-1.5">
                    <Select
                      fullWidth
                      label={t(`fields.${key}`)}
                      value={v[key]}
                      placeholder={t("fields.choose")}
                      invalid={Boolean(err(`victims.${i}.${key}`))}
                      onValueChange={(value) => {
                        set(
                          "victims",
                          form.victims.map((x, j) => (j === i ? { ...x, [key]: value } : x)),
                        );
                        setErrors((e) => ({ ...e, [`victims.${i}.${key}`]: "" }));
                      }}
                      options={enumOptions(values, names as Record<string, string>)}
                    />
                    <FieldError message={err(`victims.${i}.${key}`)} />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {form.victims.length < MAX_VICTIMS && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => set("victims", [...form.victims, { ageBand: "", gender: "" }])}
            >
              <Plus className="size-4" aria-hidden />
              {t("fields.addVictim")}
            </button>
          )}
        </fieldset>
        {(
          [
            ["perpetratorCount", PERPETRATOR_COUNTS, labels.perpetratorCount],
            ["perpetratorAge", PERPETRATOR_AGES, labels.perpetratorAge],
          ] as const
        ).map(([key, values, names]) => (
          <div key={key} className="space-y-1.5">
            <Select
              fullWidth
              label={t(`fields.${key}`)}
              value={form[key]}
              placeholder={t("fields.choose")}
              onValueChange={(v) => set(key, v)}
              invalid={Boolean(err(key))}
              options={enumOptions(values, names as Record<string, string>)}
            />
            <FieldError message={err(key)} />
          </div>
        ))}
      </Section>

      <Section title={t("sections.source")}>
        <div className="space-y-1.5">
          <Select
            fullWidth
            label={t("fields.source")}
            value={form.sourceId}
            placeholder={t("fields.choose")}
            onValueChange={(v) => set("sourceId", v)}
            invalid={Boolean(err("sourceId"))}
            options={categoryOptions("source")}
          />
          <FieldError message={err("sourceId")} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor={linksId} className="block text-sm font-medium text-neutral-700">
            {t("fields.sourceLinks")}
          </label>
          <textarea
            id={linksId}
            rows={2}
            dir="ltr"
            value={form.sourceLinks}
            onChange={(e) => set("sourceLinks", e.target.value)}
            aria-invalid={Boolean(err("sourceLinks")) || undefined}
            placeholder="https://"
            className={textareaClass}
          />
          <FieldError message={err("sourceLinks")} />
          <p className="text-xs text-neutral-500">{t("fields.sourceLinksHint", { max: MAX_SOURCE_LINKS })}</p>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={narrativeId} className="text-sm font-medium text-neutral-700">
              {t("fields.narrative")}
            </label>
            <span
              className={cn(
                "text-xs tabular-nums",
                form.narrative.length > NARRATIVE_MAX ? "text-red-700" : "text-neutral-500",
              )}
            >
              {form.narrative.length} / {NARRATIVE_MAX}
            </span>
          </div>
          <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("fields.narrativeWarning")}
          </p>
          <textarea
            id={narrativeId}
            rows={8}
            value={form.narrative}
            onChange={(e) => set("narrative", e.target.value)}
            aria-invalid={Boolean(err("narrative")) || undefined}
            className={textareaClass}
          />
          <FieldError message={err("narrative")} />
        </div>
      </Section>

      {/* Stays in reach on a phone while scrolling through the form. */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <Link
          href={cancelHref}
          onClick={(e) => {
            if (dirty && !window.confirm(t("leaveConfirm"))) e.preventDefault();
          }}
          className="min-h-11 content-center rounded-xl px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
        >
          {t("cancel")}
        </Link>
        <div className="w-auto">
          <SubmitButton busy={busy}>{t("save")}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
