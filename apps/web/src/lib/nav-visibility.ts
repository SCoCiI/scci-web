import "server-only";
import { isFeatureVisible } from "./flags";

/**
 * Links in the navigation that lead to hidden features (SPEC-0008 §8.2): community reports follow
 * the "dataRecords" flag; "Data" then links straight to the official statistics (lib/nav.ts).
 */
export async function hiddenNavHrefs(): Promise<string[]> {
  return (await isFeatureVisible("dataRecords")) ? [] : ["/data/reports"];
}
