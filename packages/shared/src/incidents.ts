import { z } from "zod";
import { COUNTIES, CONSTITUENCY_VERSION, constituenciesOf } from "./geo";
import { pageFields } from "./schemas/paging";

/** Incident records, A4 (PRD-0009, SPEC-0007 §5–§6). Fixed option lists; categories live in the database. */

export const CATEGORY_KINDS = ["incident_type", "place_type", "source"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const TIMES_OF_DAY = ["morning", "afternoon", "evening", "night", "unknown"] as const;
export const YES_NO_UNKNOWN = ["yes", "no", "unknown"] as const;
/** From least to most serious (PRD-0009 §4.2). */
export const INJURIES = [
  "none",
  "superficial",
  "self_treated",
  "medical",
  "hospitalised",
  "unknown",
] as const;
export const PERPETRATOR_COUNTS = ["one", "two_three", "four_plus", "unknown"] as const;
export const PERPETRATOR_AGES = ["adult", "minor", "both", "unknown"] as const;
export const AGE_BANDS = ["0_12", "13_17", "18_25", "26_35", "36_50", "51_67", "68_plus", "unknown"] as const;
export const GENDERS = ["female", "male", "other", "unknown"] as const;

export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export type YesNoUnknown = (typeof YES_NO_UNKNOWN)[number];
export type Injury = (typeof INJURIES)[number];
export type PerpetratorCount = (typeof PERPETRATOR_COUNTS)[number];
export type PerpetratorAge = (typeof PERPETRATOR_AGES)[number];
export type AgeBand = (typeof AGE_BANDS)[number];
export type Gender = (typeof GENDERS)[number];

export const NARRATIVE_MAX = 2000;
export const AREA_MAX = 60;
export const MAX_VICTIMS = 20;
export const MAX_SOURCE_LINKS = 5;
export const CATEGORY_NAME_MAX = 60;
export const EXPORT_MAX_ROWS = 10_000;
export { CONSTITUENCY_VERSION };

/** Today's date in Ireland, YYYY-MM-DD: records cannot be dated later. */
export const irishToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

const id = z.string().regex(/^[0-9a-f-]{36}$/);
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\/[^\s]+$/i.test(v), "http or https link");

export const incidentInputSchema = z
  .object({
    occurredOn: z.iso.date(),
    timeOfDay: z.enum(TIMES_OF_DAY).default("unknown"),
    county: z.enum(COUNTIES),
    constituency: z.string().max(40),
    area: z
      .string()
      .trim()
      .max(AREA_MAX)
      .transform((v) => v || null)
      .nullable()
      .default(null),
    placeTypeId: id,
    sourceId: id,
    typeIds: z
      .array(id)
      .min(1)
      .max(20)
      .refine((ids) => new Set(ids).size === ids.length, "duplicate"),
    racistConduct: z.enum(YES_NO_UNKNOWN),
    injury: z.enum(INJURIES),
    reportedToGarda: z.enum(YES_NO_UNKNOWN),
    perpetratorCount: z.enum(PERPETRATOR_COUNTS),
    perpetratorAge: z.enum(PERPETRATOR_AGES),
    victims: z
      .array(z.object({ ageBand: z.enum(AGE_BANDS), gender: z.enum(GENDERS) }))
      .min(1)
      .max(MAX_VICTIMS),
    sourceLinks: z.array(link).max(MAX_SOURCE_LINKS).default([]),
    narrative: z.string().trim().min(1).max(NARRATIVE_MAX),
  })
  .superRefine((v, ctx) => {
    if (!constituenciesOf(v.county).some((c) => c.key === v.constituency)) {
      ctx.addIssue({ code: "custom", path: ["constituency"], message: "not in this county" });
    }
    if (v.occurredOn > irishToday()) {
      ctx.addIssue({ code: "custom", path: ["occurredOn"], message: "in the future" });
    }
  });
export type IncidentInput = z.infer<typeof incidentInputSchema>;

export const saveIncidentSchema = z.object({ version: z.number().int().positive() }).and(incidentInputSchema);

/** List filters (also used by the export). */
export const incidentFiltersSchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  county: z.enum(COUNTIES).optional(),
  constituency: z.string().max(40).optional(),
  typeId: id.optional(),
  placeTypeId: id.optional(),
  reportedToGarda: z.enum(YES_NO_UNKNOWN).optional(),
  injury: z.enum(INJURIES).optional(),
  racistConduct: z.enum(YES_NO_UNKNOWN).optional(),
});
export type IncidentFilters = z.infer<typeof incidentFiltersSchema>;

export const listIncidentsQuery = incidentFiltersSchema.extend(pageFields);

export const areasQuery = z.object({ county: z.enum(COUNTIES) });

const name = z.string().trim().min(1).max(CATEGORY_NAME_MAX);
export const categoryNamesSchema = z.object({ nameZhHans: name, nameZhHant: name, nameEn: name });
export const createCategorySchema = categoryNamesSchema.extend({ kind: z.enum(CATEGORY_KINDS) });
export const reorderCategoriesSchema = z.object({
  kind: z.enum(CATEGORY_KINDS),
  ids: z.array(id).min(1).max(200),
});
export const mergeCategorySchema = z.object({ intoId: id });
