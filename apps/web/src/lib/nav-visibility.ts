import "server-only";

/**
 * Links in the navigation that lead to hidden features (SPEC-0008 §8.2). None at the moment:
 * "Data" always has its public tab (SPEC-0009 §8.1), whatever the "dataRecords" flag says.
 */
export async function hiddenNavHrefs(): Promise<string[]> {
  return [];
}
