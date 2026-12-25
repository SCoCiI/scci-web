import { useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";
import { IS_STAGING } from "@/lib/site";

/** Notice shown on every page of the private preview site (ADR-0005 §11). */
export function StagingBanner() {
  const t = useTranslations("staging");
  if (!IS_STAGING) return null;
  return (
    <div
      role="note"
      className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-balance text-amber-950"
    >
      <FlaskConical className="size-4 shrink-0" aria-hidden />
      <span>{t("banner")}</span>
    </div>
  );
}
