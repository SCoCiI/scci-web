import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { getLocaleInfo, PUBLIC_LOCALES } from "@scci/shared";
import { CopyButton } from "@/components/contact/copy-button";
import { QrDialog } from "@/components/contact/qr-dialog";
import { InstagramIcon } from "@/components/icons/instagram-icon";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { qrSvg } from "@/lib/qr";
import { ORG } from "@/lib/site";

// P3 Contact (docs/prd/0008-contact.md, SPEC-0010 §3): public channels only, no form.
// Addresses and handles are marked left-to-right, or Urdu pages would move the "@" to the end.
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contact" });
  const prefix = getLocaleInfo(locale)?.prefix ?? locale;
  return {
    title: t("title"),
    description: t("intro"),
    alternates: {
      canonical: `/${prefix}/contact`,
      languages: Object.fromEntries(PUBLIC_LOCALES.map((l) => [l.code, `/${l.prefix}/contact`])),
    },
    openGraph: { title: t("title"), description: t("intro") },
  };
}

// self-start: the link sits at the card's start edge even when its own text runs left to right.
const linkClass =
  "self-start font-medium break-all text-brand-700 underline underline-offset-2 hover:text-brand-900";

function Card({ icon, name, children }: { icon: ReactNode; name: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-6">
      <h2 className="flex items-center gap-3 text-lg font-semibold text-brand-900">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          {icon}
        </span>
        {name}
      </h2>
      {children}
    </li>
  );
}

export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("contact");
  const [instagramQr, whatsappQr] = await Promise.all([qrSvg(ORG.instagram.url), qrSvg(ORG.whatsapp.url)]);
  const qrLabels = (channel: string) => ({
    open: t("qr"),
    image: t("qrImage", { channel }),
    hint: t("qrHint"),
    close: t("close"),
  });

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold text-brand-700 sm:text-4xl">{t("title")}</h1>
      <p className="mt-4 max-w-3xl text-neutral-700">{t("intro")}</p>

      <ul role="list" className="mt-10 grid gap-6 md:grid-cols-3">
        <Card icon={<Mail className="size-5" aria-hidden />} name={t("email")}>
          <a id="contact-email" href={`mailto:${ORG.email}`} dir="ltr" className={linkClass}>
            {ORG.email}
          </a>
          <div className="mt-auto">
            <CopyButton
              text={ORG.email}
              targetId="contact-email"
              labels={{ copy: t("copy"), copied: t("copied"), failed: t("copyFailed") }}
            />
          </div>
        </Card>

        <Card icon={<InstagramIcon className="size-5" />} name="Instagram">
          <a
            href={ORG.instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            dir="ltr"
            className={linkClass}
          >
            {ORG.instagram.handle}
          </a>
          <div className="mt-auto">
            <QrDialog
              channel="Instagram"
              url={ORG.instagram.url}
              svg={instagramQr}
              labels={qrLabels("Instagram")}
            />
          </div>
        </Card>

        <Card icon={<WhatsAppIcon className="size-5" />} name={t("whatsapp")}>
          <a href={ORG.whatsapp.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t("joinWhatsapp")}
          </a>
          <div className="mt-auto">
            <QrDialog
              channel={t("whatsapp")}
              url={ORG.whatsapp.url}
              svg={whatsappQr}
              labels={qrLabels(t("whatsapp"))}
            />
          </div>
        </Card>
      </ul>
    </section>
  );
}
