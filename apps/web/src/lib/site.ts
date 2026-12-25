/** Fixed organisation details (from the Founding Declaration). Not translated. */
export const ORG = {
  names: {
    ga: "Coiste Sábháilteachta na Síneach in Éirinn",
    en: "Safety Committee of Chinese in Ireland",
    zh: "爱尔兰华人安全委员会",
  },
  email: "chinesesafetyie@zohomail.eu",
  instagram: {
    handle: "@safetycommitteeofchineseie",
    url: "https://www.instagram.com/safetycommitteeofchineseie",
  },
  siteUrl: "https://scci.ie",
} as const;

/** True on the private preview site (ADR-0005 §11); set at image build time. */
export const IS_STAGING = process.env.SCCI_SITE_ENV === "staging";

/**
 * Temporary feature-flag stand-in until ADR-0008 is implemented.
 * Set FEATURE_SUBSCRIBE=on in apps/web/.env.local to preview the subscribe button.
 */
export function isFeatureEnabled(flag: "subscribe"): boolean {
  if (flag === "subscribe") return process.env.FEATURE_SUBSCRIBE === "on";
  return false;
}
