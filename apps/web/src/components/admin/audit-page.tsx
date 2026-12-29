"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { errorKey, getJson } from "@/lib/admin/api";
import { Select } from "@/components/ui/select";
import { Alert } from "./form";
import { Card, PageHeader, secondaryButton } from "./ui";

/** A6 audit log (PRD-0004 §11): read-only, newest first. */

interface Entry {
  id: string;
  createdAt: string;
  action: string;
  actor: { id: string; name: string } | null;
  actorLabel: string;
  target: { type: string; id: string | null; name?: string | null; email?: string | null } | null;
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
  "flag.",
  "push.",
] as const;

export function AuditPage() {
  const t = useTranslations();
  const format = useFormatter();
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after?: string) => {
      setLoading(true);
      const params = new URLSearchParams();
      if (action) params.set("action", action);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (after) params.set("cursor", after);
      const res = await getJson<{ items: Entry[]; nextCursor: string | null }>(
        `/api/admin/audit-logs?${params}`,
      );
      setLoading(false);
      if (!res.ok) return setError(t(`errors.${errorKey(res.code)}`));
      setError(null);
      setItems((prev) => (after ? [...prev, ...res.data.items] : res.data.items));
      setCursor(res.data.nextCursor);
    },
    [action, from, to, t],
  );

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
          onValueChange={setAction}
          options={[
            { value: "", label: t("common.all") },
            ...ACTION_FILTERS.map((a) => ({ value: a, label: filterLabel[a] })),
          ]}
        />
        {(
          [
            ["from", from, setFrom],
            ["to", to, setTo],
          ] as const
        ).map(([key, value, set]) => (
          <label key={key} className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
            {t(`audit.${key}`)}
            <input
              type="date"
              value={value}
              onChange={(e) => set(e.target.value)}
              className="min-h-11 rounded-xl border border-neutral-300 bg-white px-3 text-[15px] font-normal text-neutral-900 focus-visible:outline-2 focus-visible:outline-brand-500"
            />
          </label>
        ))}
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

      {cursor && (
        <div className="mt-4 text-center">
          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={() => void load(cursor)}
          >
            {t("common.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
