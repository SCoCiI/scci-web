import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isGroup, type NavItem } from "@/lib/nav";
import { DesktopNavGroup } from "./desktop-nav-group";
import { LanguageModal } from "./language-modal";
import { MobileMenu } from "./mobile-menu";

/**
 * `showSubscribe` follows the "subscription" feature flag (PRD-0001 §3, SPEC-0005 §6.2); `nav` leaves
 * out links to hidden features (SPEC-0008 §8.2).
 */
export function SiteHeader({ showSubscribe, nav }: { showSubscribe: boolean; nav: NavItem[] }) {
  const t = useTranslations("nav");
  const meta = useTranslations("meta");

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="h-1 bg-brand-gradient" aria-hidden />
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:h-20 lg:px-8">
        <Link href="/" className="shrink-0" aria-label={`${meta("siteName")} – ${t("home")}`}>
          {/* Square mark on small screens, horizontal logo from lg up. */}
          <Image
            src="/brand/logo-mark.png"
            alt=""
            width={44}
            height={44}
            priority
            className="size-11 lg:hidden"
          />
          <Image
            src="/brand/logo-horizontal.png"
            alt=""
            width={1200}
            height={436}
            priority
            className="hidden h-14 w-auto lg:block"
          />
        </Link>

        <nav aria-label="Main" className="ms-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {nav.map((item) =>
              isGroup(item) ? (
                <li key={item.label}>
                  <DesktopNavGroup
                    label={t(item.label)}
                    links={item.children.map((c) => ({ href: c.href, label: t(c.label) }))}
                  />
                </li>
              ) : (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center rounded-md px-3 text-[15px] font-medium text-neutral-700 transition hover:bg-brand-50 hover:text-brand-700"
                  >
                    {t(item.label)}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>

        <div className="ms-auto flex items-center gap-2 lg:ms-2">
          {showSubscribe && (
            <Link
              href="/subscribe"
              className="hidden min-h-10 items-center rounded-full bg-brand-700 px-4 text-sm font-medium text-white transition hover:bg-brand-900 sm:inline-flex"
            >
              {t("subscribe")}
            </Link>
          )}
          <LanguageModal />
          <MobileMenu showSubscribe={showSubscribe} nav={nav} />
        </div>
      </div>
      <div className="h-px bg-neutral-200" aria-hidden />
    </header>
  );
}
