export type Messages = { [key: string]: string | Messages };

/** Deep-merges `override` onto `base`, so any key missing from `override` keeps the base value (ADR-0003 §6). */
export function mergeMessages(base: Messages, override: Messages): Messages {
  const result: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const baseValue = base[key];
    result[key] =
      typeof value === "object" && typeof baseValue === "object" ? mergeMessages(baseValue, value) : value;
  }
  return result;
}
