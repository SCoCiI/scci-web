"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { postJson } from "@/lib/admin/api";

export function SignOutButton() {
  const t = useTranslations("common");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await postJson("/api/auth/sign-out", {});
        router.replace("/login");
        router.refresh();
      }}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-brand-700 disabled:opacity-60"
    >
      <LogOut className="size-4" aria-hidden />
      {t("signOut")}
    </button>
  );
}
