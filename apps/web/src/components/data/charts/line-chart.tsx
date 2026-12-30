"use client";

import { useEffect, useRef, useState } from "react";
import type { CsoYearValue } from "@scci/shared";
import { niceScale } from "@/lib/data/public-view";
import { ACCENT } from "./bar-chart";

/**
 * Yearly line of the crime trend (SPEC-0009 §8.3): one series, 2 px line, y axis from zero, a
 * crosshair that snaps to the nearest year (arrow keys too), the latest value labelled at the end,
 * and an incomplete current year drawn as a hollow point. Time runs left to right on every page.
 */

const HEIGHT = 260;
const PAD = { top: 16, right: 64, bottom: 28, left: 56 };

export function LineChart({
  label,
  points,
  format,
  partial,
}: {
  label: string;
  points: CsoYearValue[];
  format: (v: number) => string;
  /** "Up to quarter N" for an incomplete year. */
  partial: (quarters: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length === 0) return null;
  const { top, ticks } = niceScale(Math.max(...points.map((p) => p.value)));
  const first = points[0]!.year;
  const last = points.at(-1)!.year;
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (year: number) =>
    PAD.left + (last === first ? plotW / 2 : ((year - first) / (last - first)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  // Complete years as a solid line; an incomplete last year joins it with a dashed one.
  const full = points.filter((p) => p.quarters === 4);
  const path = full
    .map((p, i) => `${i ? "L" : "M"}${x(p.year).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join("");
  const tail = points.at(-1)!;
  const lastFull = full.at(-1);
  const dashed =
    tail.quarters < 4 && lastFull
      ? `M${x(lastFull.year).toFixed(1)},${y(lastFull.value).toFixed(1)}L${x(tail.year).toFixed(1)},${y(tail.value).toFixed(1)}`
      : null;
  // About one year label per 70 px.
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 70))));
  const current = active === null ? null : points[active]!;
  const describe = (p: CsoYearValue) =>
    `${p.year}: ${format(p.value)}${p.quarters < 4 ? ` (${partial(p.quarters)})` : ""}`;

  const nearest = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.year) - px) < Math.abs(x(points[best]!.year) - px)) best = i;
    });
    return best;
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = active ?? points.length - 1;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? points.length - 1 : i + (e.key === "ArrowRight" ? 1 : -1);
    setActive(Math.min(points.length - 1, Math.max(0, next)));
  };

  const end = points.at(-1)!;
  return (
    <div ref={box} className="relative mt-4" dir="ltr">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`${label}. ${describe(points[0]!)} … ${describe(end)}`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setActive((a) => a ?? points.length - 1)}
        onBlur={() => setActive(null)}
        onPointerMove={(e) => setActive(nearest(e.clientX))}
        onPointerLeave={() => setActive(null)}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#e5e5e5" strokeWidth={1} />
            <text
              x={PAD.left - 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              className="fill-neutral-500 text-[11px]"
            >
              {format(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <text
              key={p.year}
              x={x(p.year)}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-neutral-500 text-[11px]"
            >
              {p.year}
            </text>
          ) : null,
        )}
        <path
          d={path}
          fill="none"
          stroke={ACCENT}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {dashed && <path d={dashed} fill="none" stroke={ACCENT} strokeWidth={2} strokeDasharray="4 4" />}
        {current && (
          <line
            x1={x(current.year)}
            x2={x(current.year)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="#a3a3a3"
            strokeWidth={1}
          />
        )}
        {points.map((p, i) => {
          const hollow = p.quarters < 4;
          const show = hollow || i === points.length - 1 || i === active;
          return show ? (
            <circle
              key={p.year}
              cx={x(p.year)}
              cy={y(p.value)}
              r={4}
              fill={hollow ? "#ffffff" : ACCENT}
              stroke={hollow ? ACCENT : "#ffffff"}
              strokeWidth={2}
              style={hollow ? undefined : { paintOrder: "stroke" }}
            />
          ) : null;
        })}
        <text
          x={x(end.year) + 8}
          y={y(end.value)}
          dy="0.32em"
          className="fill-neutral-900 text-[12px] font-medium"
        >
          {format(end.value)}
        </text>
      </svg>
      {current && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs whitespace-nowrap text-white shadow"
          style={{
            left: Math.min(Math.max(x(current.year), 60), width - 60),
            top: Math.max(0, y(current.value) - 44),
            transform: "translateX(-50%)",
          }}
          aria-live="polite"
        >
          <strong className="text-sm">{format(current.value)}</strong>{" "}
          <span className="text-neutral-300">
            {current.year}
            {current.quarters < 4 ? ` · ${partial(current.quarters)}` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
