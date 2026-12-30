"use client";

import { useFormatter } from "next-intl";
import { NO_DATA_COLOR, type colorClasses } from "@/lib/data/color-scale";

/** Colour classes of an area map, with the grey "no data" swatch (SPEC-0008 §8.7). */
export function Legend({
  classes,
  noData,
  title,
}: {
  classes: ReturnType<typeof colorClasses>;
  /** Omitted where every area has a value. */
  noData?: string;
  title: string;
}) {
  const format = useFormatter();
  const range = (c: (typeof classes)[number]) =>
    c.max === null
      ? `${format.number(c.min)}+`
      : c.min === c.max
        ? format.number(c.min)
        : `${format.number(c.min)}–${format.number(c.max)}`;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-700">
      <span className="font-medium">{title}</span>
      {classes.map((c) => (
        <span key={c.min} className="inline-flex items-center gap-1.5">
          <span className="size-4 rounded" style={{ background: c.color }} aria-hidden />
          {range(c)}
        </span>
      ))}
      {noData && (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-4 rounded" style={{ background: NO_DATA_COLOR }} aria-hidden />
          {noData}
        </span>
      )}
    </div>
  );
}
