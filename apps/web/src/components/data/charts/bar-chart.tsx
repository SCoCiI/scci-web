"use client";

import { useState } from "react";
import { niceScale } from "@/lib/data/public-view";

/**
 * Horizontal bar chart of the public data tab (SPEC-0009 §8.3). Built with HTML rather than SVG so
 * right-to-left pages (Urdu) mirror it on their own. Bars are at most 24 px thick, rounded at the
 * data end, from one baseline; every bar carries its value, so the grey bars (below 3:1 contrast)
 * are never read by colour alone. Hover or focus a row for a readout; the table below has it all.
 */

export interface BarSeries {
  key: string;
  label: string;
  color: string;
}

export interface BarGroup {
  key: string;
  label: string;
  values: Record<string, number | null>;
  /** Overrides the series colour (one series, one row highlighted: "emphasis"). */
  color?: string;
}

export const ACCENT = "#249087"; // brand-500
/** Space kept after the scale for the value label. */
const LABEL_ROOM = "3.5rem";
export const MUTED = "#a3a3a3"; // neutral-400

export function BarChart({
  label,
  series,
  groups,
  format,
  groupHeader,
  tableToggle,
  rtl = false,
}: {
  /** Accessible name of the chart (its visible title is outside). */
  label: string;
  series: BarSeries[];
  groups: BarGroup[];
  format: (v: number) => string;
  /** Header of the label column in the table view. */
  groupHeader: string;
  tableToggle: string;
  rtl?: boolean;
}) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(0, ...groups.flatMap((g) => series.map((s) => g.values[s.key] ?? 0)));
  const { top, ticks } = niceScale(max);
  const pct = (v: number) => `${(v / top) * 100}%`;
  // Hairline gridlines at the ticks, drawn as a background so every row lines up.
  // The scale stops short of the row's end, leaving room for the value after the longest bar.
  const grid = {
    backgroundImage: `linear-gradient(to ${rtl ? "left" : "right"}, #e5e5e5 1px, transparent 1px)`,
    backgroundSize: `${100 / (ticks.length - 1)}% 100%`,
    backgroundOrigin: "content-box",
    backgroundClip: "content-box",
    paddingInlineEnd: LABEL_ROOM,
  };
  const readout = (g: BarGroup) =>
    `${g.label}: ${series
      .map(
        (s) =>
          `${series.length > 1 ? `${s.label} ` : ""}${g.values[s.key] == null ? "–" : format(g.values[s.key]!)}`,
      )
      .join(", ")}`;

  return (
    <figure className="mt-4">
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-700" aria-hidden>
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-4 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <ul role="list" aria-label={label} className="space-y-1">
        {groups.map((g) => (
          <li
            key={g.key}
            tabIndex={0}
            aria-label={readout(g)}
            onPointerEnter={() => setActive(g.key)}
            onPointerLeave={() => setActive((a) => (a === g.key ? null : a))}
            onFocus={() => setActive(g.key)}
            onBlur={() => setActive((a) => (a === g.key ? null : a))}
            className="relative grid grid-cols-1 gap-x-4 rounded-lg px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 data-[active=true]:bg-neutral-50 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-center"
            data-active={active === g.key}
          >
            <span className="text-sm text-neutral-800">{g.label}</span>
            <span className="space-y-1 py-0.5" style={grid} aria-hidden>
              {series.map((s) => {
                const v = g.values[s.key];
                return (
                  <span key={s.key} className="flex items-center gap-2">
                    <span
                      className="block h-4 max-h-6 rounded-e"
                      style={{ width: v ? pct(v) : 0, minWidth: v ? 2 : 0, background: g.color ?? s.color }}
                    />
                    <span className="text-sm font-medium text-neutral-900 tabular-nums">
                      {v == null ? "–" : format(v)}
                    </span>
                  </span>
                );
              })}
            </span>
            {active === g.key && (
              <span
                role="presentation"
                className="pointer-events-none absolute end-2 -top-2 z-10 -translate-y-full rounded-lg bg-neutral-900 px-3 py-1.5 text-xs text-white shadow"
              >
                {readout(g)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div
        className="mt-1 hidden text-xs text-neutral-500 tabular-nums sm:grid sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-x-4 sm:px-2"
        aria-hidden
      >
        <span />
        <span className="relative h-4" style={{ marginInlineEnd: LABEL_ROOM }}>
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 rtl:translate-x-1/2"
              style={{ insetInlineStart: pct(t) }}
            >
              {format(t)}
            </span>
          ))}
        </span>
      </div>
      <DataTable
        toggle={tableToggle}
        head={[groupHeader, ...series.map((s) => s.label)]}
        rows={groups.map((g) => [
          g.label,
          ...series.map((s) => (g.values[s.key] == null ? "–" : format(g.values[s.key]!))),
        ])}
      />
    </figure>
  );
}

/** The numbers of a chart as a table, folded away by default (SPEC-0009 §8.3). */
export function DataTable({ toggle, head, rows }: { toggle: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium text-brand-700 hover:underline">
        {toggle}
      </summary>
      <table className="mt-2 w-full max-w-xl border-collapse text-start">
        <thead>
          <tr className="border-b border-neutral-300 text-neutral-600">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2 font-medium ${i === 0 ? "text-start" : "text-end"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-neutral-100">
              {r.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="py-2 text-start font-normal text-neutral-800">
                    {c}
                  </th>
                ) : (
                  <td key={i} className="py-2 text-end text-neutral-900 tabular-nums">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
