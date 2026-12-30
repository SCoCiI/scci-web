"use client";

import { getConstituency, victimLabel, type AgeBand, type Gender } from "@scci/shared";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { errorKey, getJson, sendJson } from "@/lib/admin/api";
import { Alert } from "../form";
import { useToast } from "../toast";
import { Badge, Card, ConfirmDialog, PageHeader, primaryButton, secondaryButton } from "../ui";
import { useCategories, useIncidentLabels, type IncidentDetail as Detail } from "./data";

/** One incident record (PRD-0009 §5.4, SPEC-0007 §9.4). */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-sm text-neutral-500">{label}</dt>
      <dd className="text-[15px] text-neutral-900">{children}</dd>
    </div>
  );
}

export function IncidentDetail({
  id,
  canEdit,
  canDelete,
}: {
  id: string;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations("incidents");
  const tc = useTranslations();
  const format = useFormatter();
  const labels = useIncidentLabels();
  const cats = useCategories();
  const router = useRouter();
  const toast = useToast();
  const [incident, setIncident] = useState<Detail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    void getJson<Detail>(`/api/admin/incidents/${id}`).then((res) =>
      res.ok ? setIncident(res.data) : setFailed(res.status === 404 ? t("notFound") : tc("errors.generic")),
    );
  }, [id, t, tc]);

  if (failed) {
    return (
      <div className="space-y-4">
        <Alert>{failed}</Alert>
        <Link href="/incidents" className={secondaryButton}>
          {t("back")}
        </Link>
      </div>
    );
  }
  if (!incident || !cats.categories)
    return <p className="text-sm text-neutral-500">{tc("common.loading")}</p>;

  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const category = (cid: string) => {
    const c = cats.categories!.find((x) => x.id === cid);
    if (!c) return "—";
    return c.active ? cats.nameOf(c) : `${cats.nameOf(c)}（${t("inactive")}）`;
  };
  const f = (key: string) => t(`fields.${key}`);
  const L = labels as unknown as Record<string, Record<string, string>>;

  return (
    <div className="space-y-5">
      <Link href="/incidents" className="text-sm font-medium text-brand-700 hover:underline">
        ← {t("back")}
      </Link>
      <PageHeader title={t("detailTitle")}>
        <div className="flex gap-2">
          {canEdit && (
            <Link href={`/incidents/${id}/edit`} className={primaryButton}>
              <Pencil className="size-4" aria-hidden />
              {t("edit")}
            </Link>
          )}
          {canDelete && (
            <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>
              <Trash2 className="size-4" aria-hidden />
              {t("delete")}
            </button>
          )}
        </div>
      </PageHeader>

      <Card>
        <h2 className="mb-2 text-lg font-bold text-brand-900">{t("sections.when")}</h2>
        <dl className="divide-y divide-neutral-100">
          <Row label={f("occurredOn")}>
            {format.dateTime(new Date(`${incident.occurredOn}T12:00:00Z`), {
              dateStyle: "long",
              timeZone: "UTC",
            })}
          </Row>
          <Row label={f("timeOfDay")}>{L.timeOfDay![incident.timeOfDay]}</Row>
          <Row label={f("county")}>{L.counties![incident.county] ?? incident.county}</Row>
          <Row label={f("constituency")}>
            {getConstituency(incident.constituency)?.name ?? incident.constituency}
          </Row>
          <Row label={f("area")}>{incident.area || "—"}</Row>
          <Row label={f("placeType")}>{category(incident.placeTypeId)}</Row>
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold text-brand-900">{t("sections.what")}</h2>
        <dl className="divide-y divide-neutral-100">
          <Row label={f("types")}>
            <span className="flex flex-wrap gap-1.5">
              {incident.typeIds.map((x) => (
                <Badge key={x} tone="brand">
                  {category(x)}
                </Badge>
              ))}
            </span>
          </Row>
          <Row label={f("racistConduct")}>{L.yesNoUnknown![incident.racistConduct]}</Row>
          <Row label={f("injury")}>{L.injury![incident.injury]}</Row>
          <Row label={f("reportedToGarda")}>{L.reported![incident.reportedToGarda]}</Row>
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold text-brand-900">{t("sections.who")}</h2>
        <dl className="divide-y divide-neutral-100">
          <Row label={f("victims")}>
            <ul className="space-y-0.5">
              {incident.victims.map((v, i) => (
                <li key={i}>
                  {t("victimLine", {
                    n: i + 1,
                    label: victimLabel(labels, v as { ageBand: AgeBand; gender: Gender }),
                  })}
                </li>
              ))}
            </ul>
          </Row>
          <Row label={f("perpetratorCount")}>{L.perpetratorCount![incident.perpetratorCount]}</Row>
          <Row label={f("perpetratorAge")}>{L.perpetratorAge![incident.perpetratorAge]}</Row>
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold text-brand-900">{t("sections.source")}</h2>
        <dl className="divide-y divide-neutral-100">
          <Row label={f("source")}>{category(incident.sourceId)}</Row>
          <Row label={f("sourceLinks")}>
            {incident.sourceLinks.length ? (
              <ul className="space-y-1">
                {incident.sourceLinks.map((l) => (
                  <li key={l}>
                    <a
                      href={l}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 break-all text-brand-700 hover:underline"
                    >
                      {l}
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              "—"
            )}
          </Row>
          <Row label={f("narrative")}>
            <p className="leading-relaxed whitespace-pre-wrap">{incident.narrative}</p>
          </Row>
        </dl>
      </Card>

      <p className="text-xs text-neutral-500">
        {t("recordedBy", { name: incident.createdBy.name, time: when(incident.createdAt) })}
        <br />
        {t("updatedBy", { name: incident.updatedBy.name, time: when(incident.updatedAt) })}
      </p>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        danger
        message={t("deleteConfirm")}
        onConfirm={async () => {
          const res = await sendJson("DELETE", `/api/admin/incidents/${id}`);
          if (!res.ok) return void toast(tc(`errors.${errorKey(res.code)}`), "error");
          toast(t("deleted"));
          router.push("/incidents");
        }}
      />
    </div>
  );
}
