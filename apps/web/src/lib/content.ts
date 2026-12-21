import type { ComponentType } from "react";

/** Locales in which the Founding Declaration is officially published (by the standing committee). */
export const DECLARATION_OFFICIAL_LOCALES = ["en", "zh-Hans", "zh-Hant", "ga"] as const;

/**
 * - `official`: one of the four officially published versions.
 * - `unofficial`: a reference translation; the English version prevails (PRD-0002 §4).
 * - `fallback`: no file for this locale yet; the English version is shown (ADR-0003 §9).
 */
export type DeclarationKind = "official" | "unofficial" | "fallback";

export async function loadDeclaration(
  locale: string,
): Promise<{ Content: ComponentType; kind: DeclarationKind }> {
  const isOfficial = (DECLARATION_OFFICIAL_LOCALES as readonly string[]).includes(locale);
  try {
    const mod = await import(`../../content/declaration/${locale}.mdx`);
    return { Content: mod.default, kind: isOfficial ? "official" : "unofficial" };
  } catch {
    const mod = await import("../../content/declaration/en.mdx");
    return { Content: mod.default, kind: "fallback" };
  }
}
