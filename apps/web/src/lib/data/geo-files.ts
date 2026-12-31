/**
 * Outline files in public/geo/, each feature with a `key` property (SPEC-0008 §6, SPEC-0009 §7).
 * Kept apart from the map component so server code can name them without loading Leaflet.
 */
export const GEO = {
  counties: "/geo/counties-2019.json",
  constituencies: "/geo/constituencies-2023.json",
  gardaDivisions: "/geo/garda-divisions.json",
} as const;
