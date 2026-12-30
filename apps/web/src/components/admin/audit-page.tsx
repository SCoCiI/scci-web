"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { errorKey, getJson } from "@/lib/admin/api";
import { ADMIN_PAGE_SIZE, type Paged } from "@scci/shared";
import { Pagination } from "./pagination";
import { Select } from "@/components/ui/select";
import { DateField } from "./date-time-field";
import { Alert } from "./form";
import { Card, PageHeader } from "./ui";

/** A6 audit log (PRD-0004 §11): read-only, newest first. */

interface Entry {
  id: string;
  createdAt: string;
  action: string;
  actor: { id: string; name: string } | null;
  actorLabel: string;
  target: {
    type: string;
    id: string | null;
    name?: string | null;
    email?: string | null;
    /** Incidents: false once the record was deleted. */
    exists?: boolean;
  } | null;
  changedFields: string[];
  ip: string | null;
}

/** Filter groups: prefix of the stored action identifiers. */
const ACTION_FILTERS = [
  "auth.login",
  "auth.otp",
  "auth.logout",
  "auth.password",
  "user.",
  "event.",
  "incident",
  "flag.",
  "push.",
] as const;

export function AuditPage() {
  const t = useTranslations();
  const format = useFormatter();
  const [action, setAction] = useState("");
  // Local calendar day; log times are shown in local time too.
  const today = new Date().toLocaleDateString("sv-SE");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState<Entry[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page) });
    if (action) params.set("action", action);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const res = await getJson<Paged<Entry>>(`/api/admin/audit-logs?${params}`);
    setLoading(false);
    if (!res.ok) return setError(t(`errors.${errorKey(res.code)}`));
    setError(null);
    setItems(res.data.items);
    setTotal(res.data.total);
  }, [action, from, to, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on filter change
    void load();
  }, [load]);

  // Message keys cannot contain dots (they mean nesting), so action IDs use underscores there.
  const actionKey = (a: string) => `audit.actions.${a.replaceAll(".", "_")}`;
  const actionLabel = (a: string) => (t.has(actionKey(a)) ? t(actionKey(a)) : a);
  const actorText = (e: Entry) =>
    e.actor
      ? e.actor.name
      : e.actorLabel.startsWith("maintenance-script:")
        ? `${t("audit.script")} (${e.actorLabel.slice(19)})`
        : t("audit.anonymous");
  const filterLabel: Record<(typeof ACTION_FILTERS)[number], string> = {
    "auth.login": `${actionLabel("auth.login.succeeded")} / ${actionLabel("auth.login.failed")}`,
    "auth.otp": actionLabel("auth.otp.sent"),
    "auth.logout": actionLabel("auth.logout"),
    "auth.password": t("settings.password"),
    "user.": t("nav.users"),
    "event.": t("nav.events"),
    incident: t("nav.incidents"),
    "flag.": t("nav.flags"),
    "push.": t("nav.pushes"),
  };

  return (
    <div>
      <PageHeader title={t("audit.title")} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Select
          fullWidth
          label={t("audit.action")}
          value={action}
          onValueChange={(v) => {
            setAction(v);
            setPage(1);
          }}
          options={[
            { value: "", label: t("common.all") },
            ...ACTION_FILTERS.map((a) => ({ value: a, label: filterLabel[a] })),
          ]}
        />
        <DateField
          label={t("audit.from")}
          value={from}
          onChange={(v) => {
            setFrom(v);
            setPage(1);
          }}
          clearable
          max={to || today}
        />
        <DateField
          label={t("audit.to")}
          value={to}
          onChange={(v) => {
            setTo(v);
            setPage(1);
          }}
          clearable
          min={from}
          max={today}
        />
      </div>

      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <Card className="p-0 sm:p-0">
        {items.length === 0 && !loading ? (
          <p className="p-6 text-sm text-neutral-500">{t("audit.empty")}</p>
        ) : (
          <ol className="divide-y divide-neutral-100">
            {items.map((e) => (
              <li key={e.id} className="grid gap-1 p-4 text-sm sm:grid-cols-[11rem_1fr] sm:gap-4 sm:px-6">
                <time dateTime={e.createdAt} className="text-neutral-500 tabular-nums">
                  {format.dateTime(new Date(e.createdAt), { dateStyle: "medium", timeStyle: "medium" })}
                </time>
                <div className="min-w-0">
                  <p className="text-neutral-900">
                    <span className="font-medium">{actorText(e)}</span>
                    <span className="mx-1.5 text-neutral-400">·</span>
                    {actionLabel(e.action)}
                    {e.target?.type === "user" && (e.target.name || e.target.email) && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        <span className="break-all">{e.target.name ?? e.target.email}</span>
                      </>
                    )}
                    {e.target?.type === "flag" && e.target.id && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        <span>
                          {t.has(`flags.items.${e.target.id}.name`)
                            ? t(`flags.items.${e.target.id}.name`)
                            : e.target.id}
                        </span>
                      </>
                    )}
                    {e.target?.type === "incident" && e.target.id && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        {e.target.exists ? (
                          <Link href={`/incidents/${e.target.id}`} className="text-brand-700 hover:underline">
                            {t("nav.incidents")}
                          </Link>
                        ) : (
                          <span className="text-neutral-500">{t("audit.deletedIncident")}</span>
                        )}
                      </>
                    )}
                    {e.target?.type === "incident_category" && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        <span>{t("audit.categoryTarget")}</span>
                      </>
                    )}
                    {e.target?.type === "push" && e.target.id && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        <Link href={`/pushes/${e.target.id}`} className="text-brand-700 hover:underline">
                          {t("nav.pushes")}
                        </Link>
                      </>
                    )}
                    {e.target?.type === "event" && (
                      <>
                        <span className="mx-1.5 text-neutral-400">→</span>
                        {e.target.name ? (
                          <Link
                            href={`/events/${e.target.id}`}
                            className="break-all text-brand-700 hover:underline"
                          >
                            {e.target.name}
                          </Link>
                        ) : (
                          <span className="text-neutral-500">{t("audit.deletedEvent")}</span>
                        )}
                      </>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {e.changedFields.length > 0 && (
                      <span className="me-3">
                        {t("audit.fields", { fields: e.changedFields.join(", ") })}
                      </span>
                    )}
                    {e.ip && <span>{t("audit.ip", { ip: e.ip })}</span>}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Pagination page={page} pageSize={ADMIN_PAGE_SIZE} total={total} onPageChange={setPage} />
    </div>
  );
}
