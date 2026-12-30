"use client";

import { INCIDENT_LABELS, type AdminLocale, type CategoryKind } from "@scci/shared";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getJson } from "@/lib/admin/api";

/** Incident categories and fixed labels in the back-office language (SPEC-0007 §4, §7.2). */

export interface Category {
  id: string;
  kind: CategoryKind;
  nameZhHans: string;
  nameZhHant: string;
  nameEn: string;
  active: boolean;
  isOther: boolean;
  /** Present for users who manage categories. */
  usage?: number;
}

export function useIncidentLabels() {
  const locale = useLocale() as AdminLocale;
  return INCIDENT_LABELS[locale] ?? INCIDENT_LABELS.en;
}

export function useCategories() {
  const locale = useLocale() as AdminLocale;
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    const res = await getJson<{ items: Category[] }>("/api/admin/incident-categories");
    if (res.ok) setCategories(res.data.items);
    else setFailed(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on mount
    void reload();
  }, [reload]);

  return useMemo(() => {
    const nameOf = (c: Category) =>
      locale === "zh-Hans" ? c.nameZhHans : locale === "zh-Hant" ? c.nameZhHant : c.nameEn;
    const byId = new Map((categories ?? []).map((c) => [c.id, c]));
    return {
      categories,
      failed,
      reload,
      nameOf,
      nameById: (id: string) => {
        const c = byId.get(id);
        return c ? nameOf(c) : "—";
      },
      /** Options of a kind in order: active ones, plus inactive ones listed in `keep`. */
      optionsOf: (kind: CategoryKind, keep: string[] = []) =>
        (categories ?? []).filter((c) => c.kind === kind && (c.active || keep.includes(c.id))),
    };
  }, [categories, failed, locale, reload]);
}

/** Wire format of GET /api/admin/incidents/:id. */
export interface IncidentDetail {
  id: string;
  version: number;
  occurredOn: string;
  timeOfDay: string;
  county: string;
  constituency: string;
  constituencyVersion: string;
  area: string | null;
  placeTypeId: string;
  sourceId: string;
  typeIds: string[];
  racistConduct: string;
  injury: string;
  reportedToGarda: string;
  perpetratorCount: string;
  perpetratorAge: string;
  victims: { ageBand: string; gender: string }[];
  sourceLinks: string[];
  narrative: string;
  createdBy: { id: string; name: string };
  updatedBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export const ELECTORAL_COMMISSION_LOOKUP = "https://electoralcommission.ie/what-constituency-am-i-in/";
