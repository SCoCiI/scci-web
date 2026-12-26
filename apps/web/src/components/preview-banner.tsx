import { Eye, EyeOff } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { PreviewStatus } from "@/lib/flags";

/** Shown to testers in preview mode (PRD-0006 §5), with a way out. */
export async function PreviewBanner({ status }: { status: PreviewStatus }) {
  if (status === "none") return null;
  const t = await getTranslations("preview");
  const active = status === "active";
  const Icon = active ? Eye : EyeOff;
  return (
    <div
      role="note"
      className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-sm font-medium ${
        active ? "bg-brand-900 text-white" : "bg-neutral-200 text-neutral-900"
      }`}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span>{active ? t("banner") : t("revoked")}</span>
      <form action="/preview/exit" method="post">
        <button
          type="submit"
          className="rounded-full border border-current px-3 py-0.5 text-xs font-semibold hover:bg-white/10"
        >
          {t("exit")}
        </button>
      </form>
    </div>
  );
}
