"use client";

import { Mail, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { errorKey, getJson, postJson } from "@/lib/admin/api";
import { Alert } from "../form";
import { Badge, Card, PageHeader, primaryButton, secondaryButton } from "../ui";

/** A5 list (PRD-0007 §4.7–§4.8): subscriber numbers on top, then the pushes. */

interface Row {
  id: string;
  status: "draft" | "sending" | "sent";
  subjects: Partial<Record<"zh-Hans" | "en", string>>;
  sentAt: string | null;
  sentBy: { id: string; name: string } | null;
  recipientCount: number;
  createdAt: string;
}

export function PushStatusBadge({ status }: { status: Row["status"] }) {
  const t = useTranslations("pushes.status");
  return (
    <Badge tone={status === "sent" ? "green" : status === "sending" ? "amber" : "neutral"}>{t(status)}</Badge>
  );
}

export function PushesPage() {
  const t = useTranslations("pushes");
  const tc = useTranslations();
  const format = useFormatter();
  const uiLocale = useLocale();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [stats, setStats] = useState<{ total: number; byLocale: Record<string, number> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (after?: string) => {
      setLoading(true);
      const r = await getJson<{ items: Row[]; nextCursor: string | null }>(
        `/api/admin/pushes${after ? `?cursor=${encodeURIComponent(after)}` : ""}`,
      );
      setLoading(false);
      if (!r.ok) return setError(tc(`errors.${errorKey(r.code)}`));
      setRows((prev) => (after && prev ? [...prev, ...r.data.items] : r.data.items));
      setCursor(r.data.nextCursor);
    },
    [tc],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on mount
    void load();
    void getJson<{ total: number; byLocale: Record<string, number> }>("/api/admin/pushes/stats").then(
      (r) => r.ok && setStats(r.data),
    );
  }, [load, tc]);

  const subjectOf = (r: Row) =>
    (uiLocale === "en" ? r.subjects.en || r.subjects["zh-Hans"] : r.subjects["zh-Hans"] || r.subjects.en) ||
    t("untitled");

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")}>
        <button
          type="button"
          className={primaryButton}
          onClick={async () => {
            const empty = { subject: "", body: "" };
            const res = await postJson<{ id: string }>("/api/admin/pushes", {
              translations: { "zh-Hans": empty, en: empty },
            });
            if (res.ok) router.push(`/pushes/${res.data.id}`);
            else setError(tc(`errors.${errorKey(res.code)}`));
          }}
        >
          <Plus className="size-4" aria-hidden />
          {t("new")}
        </button>
      </PageHeader>

      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div className="flex items-center gap-3">
            <Mail className="size-8 text-brand-500" aria-hidden />
            <div>
              <p className="text-sm text-neutral-600">{t("subscribers")}</p>
              <p className="text-2xl font-bold text-brand-900 tabular-nums">{stats?.total ?? "—"}</p>
            </div>
          </div>
          <p className="text-sm text-neutral-700">
            简体中文 <span className="font-semibold tabular-nums">{stats?.byLocale["zh-Hans"] ?? "—"}</span>
            <span className="mx-3 text-neutral-300">|</span>
            English <span className="font-semibold tabular-nums">{stats?.byLocale.en ?? "—"}</span>
          </p>
        </div>
      </Card>

      {error && <Alert>{error}</Alert>}
      {!rows && !error && <p className="text-sm text-neutral-500">{tc("common.loading")}</p>}
      {rows?.length === 0 && (
        <Card>
          <p className="text-sm text-neutral-600">{t("empty")}</p>
        </Card>
      )}
      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/pushes/${r.id}`}
                className="block rounded-2xl border border-neutral-200 bg-white p-4 hover:border-brand-500 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-neutral-900">{subjectOf(r)}</p>
                  <PushStatusBadge status={r.status} />
                </div>
                <p className="mt-2 text-xs text-neutral-500">
                  {r.sentAt && r.sentBy
                    ? t("sentBy", {
                        name: r.sentBy.name,
                        time: format.dateTime(new Date(r.sentAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                        count: r.recipientCount,
                      })
                    : t("createdAt", {
                        time: format.dateTime(new Date(r.createdAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <div className="text-center">
          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={() => void load(cursor)}
          >
            {tc("common.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
