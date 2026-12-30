import { Link } from "@/i18n/navigation";

/**
 * Tabs of the data page (PRD-0010 §3.0, SPEC-0008 §8.1). Each tab is a link (`?tab=…`), so reloading
 * and sharing keep the tab. With a single tab there is nothing to switch, so no tab bar is shown.
 */
export function DataTabs({
  tabs,
  current = tabs[0]?.key,
}: {
  tabs: { key: string; label: string }[];
  current?: string;
}) {
  if (tabs.length < 2) return null;
  return (
    <nav className="mt-6 border-b border-neutral-200">
      <ul className="-mb-px flex gap-6">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={`/data?tab=${tab.key}`}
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
