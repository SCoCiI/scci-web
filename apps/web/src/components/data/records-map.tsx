"use client";

import "leaflet/dist/leaflet.css";
import type { RecordsBy } from "@scci/shared";
import L from "leaflet";
import { Home, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { colorOf, type ColorClass } from "@/lib/data/color-scale";
import type { AreaRow } from "@/lib/data/records";
import { addBasemap, BASEMAP_URL, SEA } from "./basemap";

/**
 * Interactive map of the "Our records" tab (SPEC-0008 §8.5): area outlines coloured by count.
 * Loaded only on the data page, in the browser, over the self-hosted basemap (SPEC-0008 §7).
 */

/**
 * Portrait frame around the whole island, the extent of the basemap (PRD-0010 §3.4). The map box has
 * the same shape (FRAME_ASPECT) and can neither zoom out nor be dragged beyond it, so it never
 * shows anything outside the basemap.
 */
const MAX_BOUNDS = L.latLngBounds([51.2, -11.0], [55.6, -5.0]);
/** The Republic of Ireland: the first view and the "Ireland" button. */
const IRELAND = L.latLngBounds([51.4, -10.7], [55.45, -5.95]);
/** County Dublin, for the "Dublin" button. */
const DUBLIN = L.latLngBounds([53.17, -6.55], [53.64, -6.0]);
const MAX_ZOOM = 13;
/** Width / height of the frame in Web Mercator: 6° of longitude by 51.2°–55.6° of latitude. */
export const FRAME_ASPECT = "1000 / 1231";

const FILES: Record<RecordsBy, string> = {
  county: "/geo/counties-2019.json",
  constituency: "/geo/constituencies-2023.json",
};
const geoCache = new Map<RecordsBy, Promise<GeoJSON.FeatureCollection>>();
const loadGeo = (by: RecordsBy) => {
  let p = geoCache.get(by);
  if (!p) {
    p = fetch(FILES[by]).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<GeoJSON.FeatureCollection>;
    });
    p.catch(() => geoCache.delete(by));
    geoCache.set(by, p);
  }
  return p;
};

export interface MapLabels {
  region: string;
  seeTable: string;
  zoomIn: string;
  zoomOut: string;
  dublin: string;
  ireland: string;
  wheelHint: string;
  touchHint: string;
  /** "Carlow: 3 incidents" / "Carlow: no data" */
  areaLabel: (row: AreaRow) => string;
  attribution: string;
}

const baseStyle = (fill: string): L.PathOptions => ({
  color: "#ffffff",
  weight: 1,
  fillColor: fill,
  // Lighter over the basemap, so roads and coast still show through.
  fillOpacity: BASEMAP_URL ? 0.7 : 0.85,
});
const activeStyle: L.PathOptions = { color: "#0f403b", weight: 2.5 };

export default function RecordsMap({
  by,
  rows,
  classes,
  labels,
  tableId,
  locale,
}: {
  locale: string;
  by: RecordsBy;
  rows: AreaRow[];
  classes: ColorClass[];
  labels: MapLabels;
  tableId: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number>(undefined);
  // The latest rows and labels, read by layer event handlers without re-binding them.
  const latest = useRef({ rows, classes, labels });

  const flash = (text: string) => {
    setHint(text);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 1500);
  };

  // Colour and labels follow the numbers, without rebuilding the layer or moving the map.
  const paint = () => {
    const g = layer.current;
    if (!g) return;
    const { rows, classes, labels } = latest.current;
    g.eachLayer((l) => {
      const p = l as L.Path & { feature?: GeoJSON.Feature };
      const key = (p.feature?.properties as { key: string } | undefined)?.key;
      const row = rows.find((r) => r.key === key);
      if (!row) return;
      p.setStyle({ fillColor: colorOf(row.count, classes) });
      p.getElement()?.setAttribute("aria-label", labels.areaLabel(row));
      p.setTooltipContent(labels.areaLabel(row));
    });
  };
  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const m = L.map(el.current, {
      maxBounds: MAX_BOUNDS,
      maxBoundsViscosity: 1,
      maxZoom: MAX_ZOOM,
      zoomSnap: 0.25,
      zoomControl: false,
      // Wheel and one finger scroll the page (SPEC-0008 §8.5); zoom with Ctrl/⌘ + wheel or two fingers.
      scrollWheelZoom: false,
      dragging: !touch,
      touchZoom: true,
      attributionControl: true,
    });
    m.attributionControl.setPrefix(false).addAttribution(labels.attribution);
    // The furthest out is where the frame just covers the box.
    const fit = () => m.setMinZoom(m.getBoundsZoom(MAX_BOUNDS, true));
    fit();
    m.fitBounds(IRELAND);
    m.on("resize", fit);
    let alive = true;
    void addBasemap(m, MAX_BOUNDS, MAX_ZOOM, locale, () => alive);

    const container = el.current;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 0.5 : -0.5;
        m.setZoomAround(m.mouseEventToContainerPoint(e as unknown as MouseEvent), m.getZoom() + step);
      } else {
        flash(latest.current.labels.wheelHint);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) flash(latest.current.labels.touchHint);
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    if (touch) container.addEventListener("touchmove", onTouchMove, { passive: true });
    map.current = m;
    return () => {
      alive = false;
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("touchmove", onTouchMove);
      window.clearTimeout(hintTimer.current);
      m.remove();
      map.current = null;
      layer.current = null;
    };
    // labels.attribution is fixed for a page; the map is created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Replace the outlines when switching between counties and constituencies.
  useEffect(() => {
    let cancelled = false;
    void loadGeo(by)
      .then((geo) => {
        const m = map.current;
        if (cancelled || !m) return;
        layer.current?.remove();
        const rowOf = (key: string) => latest.current.rows.find((r) => r.key === key);
        const g = L.geoJSON(geo, {
          style: () => baseStyle("#d4d4d4"),
          onEachFeature: (feature, path) => {
            const key = (feature.properties as { key: string }).key;
            const text = () => {
              const row = rowOf(key);
              return row ? latest.current.labels.areaLabel(row) : key;
            };
            const p = path as L.Path;
            p.bindTooltip(text, { sticky: true, direction: "top", className: "records-tooltip" });
            p.on("mouseover", () => p.setStyle(activeStyle).bringToFront());
            p.on("mouseout", () => {
              p.setStyle({ color: "#ffffff", weight: 1 });
            });
            // Tap on touch screens.
            p.on("click", (e: L.LeafletMouseEvent) => p.openTooltip(e.latlng));
            p.on("add", () => {
              const node = p.getElement();
              if (!node) return;
              node.setAttribute("tabindex", "0");
              node.setAttribute("role", "img");
              node.setAttribute("aria-label", text());
              node.setAttribute("data-area", key);
              node.addEventListener("focus", () => {
                p.setStyle(activeStyle).bringToFront();
                p.openTooltip((p as L.Polygon).getCenter());
              });
              node.addEventListener("blur", () => {
                p.setStyle({ color: "#ffffff", weight: 1 });
                p.closeTooltip();
              });
            });
          },
        }).addTo(m);
        layer.current = g;
        paint();
      })
      .catch((err: unknown) => console.warn("Area outlines failed to load", err));
    return () => {
      cancelled = true;
    };
  }, [by]);

  useEffect(() => {
    latest.current = { rows, classes, labels };
    paint();
  }, [rows, classes, labels]);

  const button =
    "flex size-10 items-center justify-center rounded-lg bg-white text-neutral-700 shadow ring-1 ring-neutral-200 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500";

  return (
    <div className="relative isolate">
      <div
        ref={el}
        role="region"
        aria-label={labels.region}
        aria-describedby={`${tableId}-hint`}
        // Leaflet's own stylesheet sets a grey background, too close to "no data"; sea blue instead.
        style={{ background: SEA, aspectRatio: FRAME_ASPECT }}
        className="w-full overflow-hidden rounded-2xl"
      />
      <div className="absolute end-3 top-3 z-[1000] flex flex-col gap-2">
        <button
          type="button"
          className={button}
          aria-label={labels.zoomIn}
          onClick={() => map.current?.zoomIn()}
        >
          <Plus className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          className={button}
          aria-label={labels.zoomOut}
          onClick={() => map.current?.zoomOut()}
        >
          <Minus className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          className={`${button} w-auto px-3 text-sm font-medium`}
          onClick={() => map.current?.flyToBounds(DUBLIN, { duration: 0.6 })}
        >
          {labels.dublin}
        </button>
        <button
          type="button"
          className={button}
          aria-label={labels.ireland}
          title={labels.ireland}
          onClick={() => map.current?.flyToBounds(IRELAND, { duration: 0.6 })}
        >
          <Home className="size-5" aria-hidden />
        </button>
      </div>
      {hint && (
        <div
          className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center rounded-2xl bg-black/35 p-6 text-center text-base font-medium text-white"
          aria-hidden
        >
          {hint}
        </div>
      )}
      <p id={`${tableId}-hint`} className="sr-only">
        {labels.seeTable}
      </p>
    </div>
  );
}
