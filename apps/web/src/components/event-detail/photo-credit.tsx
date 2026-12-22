import { useTranslations } from "next-intl";
import type { PhotoCredit as Credit } from "@/lib/event-detail";
import { cn } from "@/lib/cn";

/** "Photo: author · licence" with links when a source/licence is known. */
export function PhotoCredit({ credit, className }: { credit?: Credit; className?: string }) {
  const t = useTranslations("eventDetail");
  if (!credit) return null;
  const author = t("photoBy", { author: credit.author });
  return (
    <span className={cn("text-xs text-neutral-500", className)}>
      {credit.sourceUrl ? (
        <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
          {author}
        </a>
      ) : (
        author
      )}
      {credit.license && credit.licenseUrl && (
        <>
          {" · "}
          <a
            href={credit.licenseUrl}
            target="_blank"
            rel="noopener noreferrer license"
            className="hover:underline"
          >
            {credit.license}
          </a>
        </>
      )}
    </span>
  );
}
