import { language_script_pairs } from "@protomaps/basemaps";

/**
 * Language of place names on the basemap (SPEC-0008 §7.3). Labels use `name:<lang>` from
 * OpenStreetMap and fall back to the local name; languages the basemap does not carry show English.
 */
const SUPPORTED = new Set(language_script_pairs.map((p) => p.lang));

export const basemapLang = (locale: string) => (SUPPORTED.has(locale) ? locale : "en");
