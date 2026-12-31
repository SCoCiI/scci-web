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
  /**
   * Invite link of the WhatsApp community (PRD-0008 §4, SPEC-0010 §2). New members need an admin's
   * approval. If an admin resets the link in WhatsApp, change it here; the QR code follows.
   * Links here never carry share or tracking parameters.
   */
  whatsapp: {
    url: "https://chat.whatsapp.com/BCppUDeAdOIG8P2rHelNNC",
  },
  siteUrl: "https://scci.ie",
} as const;

/** True on the private preview site (ADR-0005 §11); set at image build time. */
export const IS_STAGING = process.env.SCCI_SITE_ENV === "staging";
