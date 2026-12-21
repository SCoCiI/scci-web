import type { Metadata } from "next";
import { Download, Info, TriangleAlert } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { Link } from "@/i18n/navigation";
import { DECLARATION_OFFICIAL_LOCALES, loadDeclaration } from "@/lib/content";

// P13 Founding Declaration (docs/prd/0002-declaration.md).
type Props = { params: Promise<{ locale: string }> };

const PDF_URL = "/documents/scci-founding-declaration.pdf";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "declaration" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("title"),
    description: t("description"),
    alternates: {
      canonical: `/${prefix}/declaration`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/declaration`])),
    },
    openGraph: { title: t("title"), description: t("description"), type: "article" },
  };
}

function OfficialVersionLinks({ exclude }: { exclude?: string }) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      {DECLARATION_OFFICIAL_LOCALES.filter((l) => l !== exclude).map((l) => (
        <Link
          key={l}
          href="/declaration"
          locale={l}
          lang={l}
          className="font-medium text-brand-700 underline"
        >
          {getLocaleInfo(l)?.nativeName}
        </Link>
      ))}
    </span>
  );
}

function UnofficialNotice({ text, label }: { text: string; label: string }) {
  return (
    <div
      role="note"
      data-testid="unofficial-notice"
      className="flex items-start gap-3 rounded-xl border border-yellow bg-yellow/15 p-4 text-[15px] text-neutral-800"
    >
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
      <div className="space-y-2">
        <p className="font-medium">{text}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{label}</span>
          <OfficialVersionLinks />
        </p>
      </div>
    </div>
  );
}

export default async function DeclarationPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("declaration");
  const { Content, kind } = await loadDeclaration(locale);

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      {kind === "unofficial" && (
        <div className="mb-8">
          <UnofficialNotice text={t("unofficialNotice")} label={t("officialVersions")} />
        </div>
      )}

      {kind === "fallback" && (
        <div
          role="note"
          className="mb-8 flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-[15px] text-brand-900"
        >
          <Info className="mt-0.5 size-5 shrink-0 text-brand-500" aria-hidden />
          <div className="space-y-2">
            <p>{t("officialLanguagesNotice")}</p>
            <OfficialVersionLinks exclude="en" />
          </div>
        </div>
      )}

      {/* When no translation exists, the English text is shown, so mark its language. */}
      <div
        lang={kind === "fallback" ? "en" : locale}
        dir={kind === "fallback" ? "ltr" : undefined}
        className="prose-scci"
      >
        <Content />
      </div>

      {kind === "unofficial" && (
        <div className="mt-10">
          <UnofficialNotice text={t("unofficialNotice")} label={t("officialVersions")} />
        </div>
      )}

      <div className="mt-12 border-t border-neutral-200 pt-8">
        <a
          href={PDF_URL}
          download
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-500 px-5 font-medium text-brand-700 transition hover:bg-brand-50"
        >
          <Download className="size-4" aria-hidden />
          {t("downloadPdf")}
        </a>
        <p className="mt-2 text-sm text-neutral-500">{t("downloadPdfHint")}</p>
      </div>
    </article>
  );
}
