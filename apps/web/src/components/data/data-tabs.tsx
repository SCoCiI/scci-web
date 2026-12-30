import { Link } from "@/i18n/navigation";

/**
 * Tabs of the official statistics page (SPEC-0009 §8.1). Each tab is its own address, so reloading
 * and sharing keep it; long labels wrap onto a second line instead of scrolling out of sight.
 */
export function DataTabs({
  tabs,
  current,
  label,
}: {
  tabs: { key: string; label: string; href: string }[];
  current: string;
  /** Accessible name of the tab bar. */
  label: string;
}) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={label} className="mt-6 border-b border-neutral-200">
      <ul className="-mb-px flex flex-wrap gap-x-6">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.key === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center border-b-2 border-transparent text-[15px] font-medium text-neutral-600 hover:text-brand-700 aria-[current=page]:border-brand-700 aria-[current=page]:text-brand-700"
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
