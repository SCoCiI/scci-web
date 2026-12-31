/** Public site navigation (docs/prd/0001-site-shell.md §3). Labels are message keys under `nav`. */
export type NavLink = { href: string; label: string };
export type NavItem = NavLink | { label: string; children: NavLink[] };

export const MAIN_NAV: NavItem[] = [
  {
    label: "events",
    children: [
      { href: "/events/upcoming", label: "upcoming" },
      { href: "/events/past", label: "past" },
    ],
  },
  { href: "/help", label: "help" },
  {
    label: "data",
    children: [
      { href: "/data/reports", label: "reports" },
      { href: "/data/statistics", label: "statistics" },
    ],
  },
  {
    label: "about",
    children: [
      { href: "/about", label: "aboutUs" },
      { href: "/declaration", label: "declaration" },
      { href: "/volunteer", label: "joinUs" },
      { href: "/contact", label: "contact" },
    ],
  },
];

export function isGroup(item: NavItem): item is { label: string; children: NavLink[] } {
  return "children" in item;
}

/**
 * The navigation without the links whose features are hidden (SPEC-0008 §8.2). A group left with
 * one link becomes that link under the group's name: "Data" goes straight to the official
 * statistics while community reports are hidden.
 */
export function visibleNav(hidden: readonly string[]): NavItem[] {
  return MAIN_NAV.flatMap((item): NavItem[] => {
    if (!isGroup(item)) return hidden.includes(item.href) ? [] : [item];
    const children = item.children.filter((c) => !hidden.includes(c.href));
    if (children.length === 1) return [{ href: children[0]!.href, label: item.label }];
    return children.length ? [{ ...item, children }] : [];
  });
}
