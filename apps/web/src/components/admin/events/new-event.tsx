"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { errorKey, postJson } from "@/lib/admin/api";
import { DateTimeField } from "../date-time-field";
import { Alert, Field, SubmitButton } from "../form";
import { Card, PageHeader } from "../ui";
import { emptyTranslation, payloadFromForm } from "./types";

/** First step of a new event: start time and the two required titles (SPEC-0004 §8.2). */
export function NewEvent() {
  const t = useTranslations("events");
  const tc = useTranslations();
  const router = useRouter();
  const [startsAt, setStartsAt] = useState("");
  const [en, setEn] = useState("");
  const [zh, setZh] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="max-w-xl">
      <PageHeader title={t("new")} />
      <Card>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            const res = await postJson<{ id: string }>(
              "/api/admin/events",
              payloadFromForm({
                startsAt,
                endsAt: "",
                city: "",
                address: "",
                mapUrl: "",
                registrationUrl: "",
                slug: "",
                translations: {
                  en: { ...emptyTranslation(), title: en },
                  "zh-Hans": { ...emptyTranslation(), title: zh },
                },
              }),
            );
            setBusy(false);
            if (!res.ok) {
              setError(tc(`errors.${errorKey(res.code)}`));
              return;
            }
            router.push(`/events/${res.data.id}`);
          }}
        >
          <DateTimeField
            label={t("fields.startsAt")}
            hint={t("irishTime")}
            value={startsAt}
            onChange={setStartsAt}
          />
          <Field
            label={t("fields.titleEn")}
            hint={t("hints.titleEn")}
            lang="en"
            value={en}
            maxLength={80}
            onChange={(e) => setEn(e.target.value)}
            required
          />
          <Field
            label={t("fields.titleZh")}
            lang="zh-Hans"
            value={zh}
            maxLength={80}
            onChange={(e) => setZh(e.target.value)}
            required
          />
          {error && <Alert>{error}</Alert>}
          <SubmitButton busy={busy} disabled={!startsAt}>
            {t("create")}
          </SubmitButton>
        </form>
      </Card>
    </div>
  );
}
