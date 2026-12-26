"use client";

import { FLAG_STATES, type FeatureFlag, type FlagState } from "@scci/shared";
import { Check, Copy, Link2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { errorKey, getJson, postJson, sendJson } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { Alert } from "./form";
import { useToast } from "./toast";
import { Card, ConfirmDialog, PageHeader, primaryButton, secondaryButton } from "./ui";

/** A7 feature flags (PRD-0006 §4–§5). */

interface Flag {
  key: FeatureFlag;
  state: FlagState;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
}

export function FlagsPage() {
  const t = useTranslations("flags");
  const tc = useTranslations();
  const format = useFormatter();
  const toast = useToast();
  const [flags, setFlags] = useState<Flag[] | null>(null);
  const [previewAvailable, setPreviewAvailable] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | {
    message: string;
    run: () => Promise<void>;
    danger?: boolean;
  }>(null);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await getJson<{ items: Flag[]; previewAvailable: boolean }>("/api/admin/flags");
    if (!res.ok) return setError(tc(`errors.${errorKey(res.code)}`));
    setFlags(res.data.items);
    setPreviewAvailable(res.data.previewAvailable);
  }, [tc]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  async function setState(flag: Flag, state: FlagState) {
    const res = await sendJson("PUT", `/api/admin/flags/${flag.key}`, { state });
    if (!res.ok) return setError(tc(`errors.${errorKey(res.code)}`));
    setError(null);
    toast(t("toast.changed", { name: t(`items.${flag.key}.name`), state: t(`states.${state}`) }));
    await load();
  }

  function choose(flag: Flag, state: FlagState) {
    if (state === flag.state) return;
    // Going public, or taking a public feature away, is confirmed first (PRD-0006 §4).
    if (state === "on" || flag.state === "on") {
      setConfirm({
        message: state === "on" ? t("confirm.on") : t("confirm.offFromOn"),
        run: () => setState(flag, state),
        danger: state !== "on",
      });
    } else {
      void setState(flag, state);
    }
  }

  async function createLink() {
    const res = await postJson<{ url: string; expiresAt: string }>("/api/admin/flags/preview-links", {});
    if (!res.ok) return setError(tc(`errors.${errorKey(res.code)}`));
    setLink(res.data);
    setCopied(false);
  }

  async function revoke() {
    const res = await postJson("/api/admin/flags/preview/revoke", {});
    if (!res.ok) return setError(tc(`errors.${errorKey(res.code)}`));
    setLink(null);
    toast(t("toast.revoked"));
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} />
      <p className="-mt-3 text-sm text-neutral-600">{t("intro")}</p>
      {error && <Alert>{error}</Alert>}
      {!flags && !error && <p className="text-sm text-neutral-500">{tc("common.loading")}</p>}

      {flags?.map((flag) => (
        <Card key={flag.key}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-neutral-900">{t(`items.${flag.key}.name`)}</h2>
              <p className="mt-1 text-sm text-neutral-600">{t(`items.${flag.key}.description`)}</p>
              <p className="mt-2 text-xs text-neutral-500">
                {flag.updatedAt && flag.updatedBy
                  ? t("lastChanged", {
                      name: flag.updatedBy.name,
                      time: format.dateTime(new Date(flag.updatedAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    })
                  : t("neverChanged")}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label={t(`items.${flag.key}.name`)}
              className="flex rounded-xl border border-neutral-300 p-1"
            >
              {FLAG_STATES.map((state) => (
                <button
                  key={state}
                  type="button"
                  role="radio"
                  aria-checked={flag.state === state}
                  onClick={() => choose(flag, state)}
                  className={cn(
                    "min-h-10 rounded-lg px-3 text-sm font-medium whitespace-nowrap",
                    flag.state === state
                      ? state === "on"
                        ? "bg-green-700 text-white"
                        : state === "limited"
                          ? "bg-amber-500 text-white"
                          : "bg-neutral-700 text-white"
                      : "text-neutral-600 hover:bg-neutral-100",
                  )}
                >
                  {t(`states.${state}`)}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-3 text-sm text-neutral-700">{t(`stateHelp.${flag.state}`)}</p>
        </Card>
      ))}

      <Card>
        <h2 className="text-lg font-semibold text-neutral-900">{t("preview.title")}</h2>
        <p className="mt-1 text-sm text-neutral-600">{t("preview.intro")}</p>
        {!previewAvailable && <Alert tone="info">{t("preview.unavailable")}</Alert>}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            className={primaryButton}
            onClick={() => void createLink()}
            disabled={!previewAvailable}
          >
            <Link2 className="size-4" aria-hidden />
            {t("preview.create")}
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setConfirm({ message: t("confirm.revoke"), run: revoke, danger: true })}
          >
            {t("preview.revoke")}
          </button>
        </div>
        {link && (
          <div className="mt-4 space-y-2 rounded-xl bg-brand-50 p-4">
            <div className="flex gap-2">
              <input
                readOnly
                value={link.url}
                aria-label={t("preview.link")}
                dir="ltr"
                onFocus={(e) => e.target.select()}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-3 text-sm"
              />
              <button
                type="button"
                className={secondaryButton}
                onClick={async () => {
                  await navigator.clipboard.writeText(link.url);
                  setCopied(true);
                }}
              >
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied ? t("preview.copied") : t("preview.copy")}
              </button>
            </div>
            <p className="text-xs text-neutral-600">
              {t("preview.expires", {
                time: format.dateTime(new Date(link.expiresAt), { dateStyle: "medium", timeStyle: "short" }),
              })}
            </p>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        onConfirm={async () => {
          await confirm?.run();
        }}
      />
    </div>
  );
}
