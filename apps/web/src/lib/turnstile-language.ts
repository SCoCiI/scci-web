/**
 * Turnstile takes ISO 639-1 codes, optionally with a country ("zh-cn"), not script subtags like
 * "zh-Hans". Our locale codes are mapped; anything it may not know falls back to "auto".
 */
export function turnstileLanguage(locale: string): string {
  const special: Record<string, string> = { "zh-Hans": "zh-cn", "zh-Hant": "zh-tw", fil: "tl" };
  if (special[locale]) return special[locale];
  return /^[a-z]{2}$/.test(locale) ? locale : "auto";
}
