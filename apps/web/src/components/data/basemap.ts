import type L from "leaflet";
import { basemapLang } from "@/lib/data/basemap-lang";

/**
 * Self-hosted OpenStreetMap basemap of the data page (SPEC-0008 §7): one .pmtiles file in this
 * site's R2 bucket, read with HTTP Range requests and drawn in the browser by protomaps-leaflet.
 * Nothing is loaded from third parties.
 *
 * Two layers share one archive: shapes below the area colours, place names above them (in a pane
 * that ignores the pointer), so colouring never hides a town's name.
 */

export const BASEMAP_URL = process.env.NEXT_PUBLIC_BASEMAP_URL ?? "";
/** Soft sea colour, also behind the map outside the basemap's frame (the frame is portrait). */
export const SEA = "#d5e7ee";
/**
 * Land outside our areas (Northern Ireland, Scotland…) in a light grey, paler than "no data"
 * (#d4d4d4): the basemap's greens (grass, farmland, woods, parks) looked like our brand-green
 * colour classes.
 */
export const LAND = "#ececec";
const LAND_FILLS = [
  "earth",
  "park_a",
  "park_b",
  "wood_a",
  "wood_b",
  "scrub_a",
  "scrub_b",
  "glacier",
  "sand",
  "beach",
  "zoo",
  "pedestrian",
  "school",
  "hospital",
  "industrial",
  "aerodrome",
  "military",
] as const;

/** Memoises byte ranges so both layers read each tile from the network once. */
function sharedSource(url: string, Source: typeof import("pmtiles").FetchSource) {
  const inner = new Source(url);
  const cache = new Map<string, ReturnType<typeof inner.getBytes>>();
  return {
    getKey: () => url,
    getBytes(offset: number, length: number, _signal?: AbortSignal, etag?: string) {
      const key = `${offset}:${length}`;
      let p = cache.get(key);
      if (!p) {
        // No abort signal: the other layer may still want the same bytes.
        p = inner.getBytes(offset, length, undefined, etag);
        p.catch(() => cache.delete(key));
        cache.set(key, p);
        if (cache.size > 400) cache.delete(cache.keys().next().value!);
      }
      return p;
    },
  };
}

/**
 * One archive per page, shared by every map on it (the public data tab has two): separate readers
 * of the same file raced each other and some tile requests failed. Fails early (and quietly, in
 * addBasemap) when the file cannot be read, e.g. a CORS or network error; then the next map tries
 * again.
 */
let archivePromise: Promise<import("pmtiles").PMTiles> | null = null;
function sharedArchive(url: string) {
  archivePromise ??= import("pmtiles").then(async ({ PMTiles, FetchSource }) => {
    const archive = new PMTiles(sharedSource(url, FetchSource));
    await archive.getHeader();
    return archive;
  });
  archivePromise.catch(() => (archivePromise = null));
  return archivePromise;
}

/** `alive` turns false once the map is removed (React may mount it twice in development). */
export async function addBasemap(
  map: L.Map,
  bounds: L.LatLngBounds,
  maxZoom: number,
  locale: string,
  alive: () => boolean,
) {
  if (!BASEMAP_URL) return;
  try {
    const [{ leafletLayer, paintRules, labelRules }, { namedFlavor }, archive] = await Promise.all([
      import("protomaps-leaflet"),
      import("@protomaps/basemaps"),
      sharedArchive(BASEMAP_URL),
    ]);
    if (!alive()) return;

    // The light theme with a calmer sea and grey land, so only our areas carry colour.
    const light = namedFlavor("light");
    const flavor = {
      ...light,
      ...Object.fromEntries(LAND_FILLS.map((k) => [k, LAND])),
      landcover: light.landcover && {
        grassland: LAND,
        barren: LAND,
        urban_area: LAND,
        farmland: LAND,
        glacier: LAND,
        scrub: LAND,
        forest: LAND,
      },
      water: SEA,
      background: SEA,
    };
    const common = { url: archive, bounds, maxDataZoom: maxZoom, maxZoom, noWrap: true };
    leafletLayer({
      ...common,
      paintRules: paintRules(flavor),
      labelRules: [],
      backgroundColor: flavor.background,
      attribution:
        '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);

    const pane = map.getPane("basemapLabels") ?? map.createPane("basemapLabels");
    pane.style.zIndex = "450"; // above the area colours (400), below tooltips (650)
    pane.style.pointerEvents = "none";
    leafletLayer({
      ...common,
      pane: "basemapLabels",
      paintRules: [],
      labelRules: labelRules(flavor, basemapLang(locale)),
      attribution: "",
    }).addTo(map);
  } catch (err) {
    // Without a basemap the areas still show on the plain background (SPEC-0008 §8.6).
    console.warn("Basemap failed to load", err);
  }
}
