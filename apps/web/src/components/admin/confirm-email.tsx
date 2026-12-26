"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { postJson } from "@/lib/admin/api";
import { Alert, FormTitle } from "./form";

/** Opens from the confirmation email and applies the change (PRD-0004 §9, §10). */
export function ConfirmEmail({ token }: { token: string }) {
  const t = useTranslations();
  const [state, setState] = useState<"working" | "done" | "invalid">(token ? "working" : "invalid");
  const sent = useRef(false);
  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    void postJson("/api/auth/confirm-email", { token }).then((res) => setState(res.ok ? "done" : "invalid"));
  }, [token]);
  return (
    <div className="space-y-5">
      <FormTitle>{t("confirmEmail.title")}</FormTitle>
      {state === "working" && <p className="text-sm text-neutral-500">{t("confirmEmail.working")}</p>}
      {state === "done" && <Alert tone="success">{t("confirmEmail.done")}</Alert>}
      {state === "invalid" && <Alert>{t("confirmEmail.invalid")}</Alert>}
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          {t("common.backToLogin")}
        </Link>
      </p>
    </div>
  );
}
