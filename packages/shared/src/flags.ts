/**
 * Feature flags (docs/prd/0006-feature-flags.md, docs/spec/0005-feature-flags.md §2).
 * Flags are declared here, with the feature; the back office only changes their state.
 * A flag without a database record, or one that cannot be read, is off (ADR-0008 §2).
 */
export const FEATURE_FLAGS = ["subscription", "dataRecords"] as const;
export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

export const FLAG_STATES = ["off", "limited", "on"] as const;
export type FlagState = (typeof FLAG_STATES)[number];

export const isFeatureFlag = (value: unknown): value is FeatureFlag =>
  FEATURE_FLAGS.includes(value as FeatureFlag);

/** Every declared flag off: the safe default when the state is unknown. */
export const ALL_FLAGS_OFF = Object.fromEntries(FEATURE_FLAGS.map((f) => [f, "off"])) as Record<
  FeatureFlag,
  FlagState
>;
