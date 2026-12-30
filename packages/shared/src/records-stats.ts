import { z } from "zod";
import { irishToday } from "./incidents";

/**
 * Public statistics of our incident records (PRD-0010 §3–§4, SPEC-0008 §5): counts per county or
 * constituency for a year, never any field of a record.
 */

export const RECORDS_FIRST_YEAR = 2020;
export const RECORDS_BY = ["county", "constituency"] as const;
export type RecordsBy = (typeof RECORDS_BY)[number];

export const currentIrishYear = (now = new Date()) => Number(irishToday(now).slice(0, 4));

/** Query of GET /api/public/records/stats. Missing values fall back to this year and counties. */
export const recordsStatsQuerySchema = z.object({
  year: z
    .union([
      z.literal("all"),
      z
        .string()
        .regex(/^\d{4}$/)
        .transform(Number)
        .refine((y) => y >= RECORDS_FIRST_YEAR && y <= currentIrishYear(), "out of range"),
    ])
    .optional()
    .transform((y) => y ?? currentIrishYear()),
  by: z.enum(RECORDS_BY).default("county"),
});
export type RecordsStatsQuery = z.infer<typeof recordsStatsQuerySchema>;

export interface RecordsStats {
  year: number | "all";
  by: RecordsBy;
  total: number;
  /** Area key → count; areas without records are left out. */
  counts: Record<string, number>;
  /** Years with records, plus this year, ascending. */
  years: number[];
}
