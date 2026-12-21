/** Public site navigation (docs/prd/0001-site-shell.md §3). Labels are message keys under `nav`. */
export type NavLink = { href: string; label: string };
export type NavItem = NavLink | { label: string; children: NavLink[] };

export const MAIN_NAV: NavItem[] = [
  {
    label: "about",
    children: [
      { href: "/about", label: "aboutUs" },
      { href: "/declaration", label: "declaration" },
    ],
  },
  {
    label: "events",
    children: [
      { href: "/events/upcoming", label: "upcoming" },
      { href: "/events/past", label: "past" },
    ],
  },
  { href: "/help", label: "help" },
  { href: "/data", label: "data" },
  { href: "/volunteer", label: "joinUs" },
  { href: "/contact", label: "contact" },
];

export function isGroup(item: NavItem): item is { label: string; children: NavLink[] } {
  return "children" in item;
}
