import "server-only";
import { isFeatureVisible } from "./flags";

/**
 * Links in the navigation that lead to hidden features (SPEC-0008 §8.2). "Data" has one tab so
 * far; when the CSO tab arrives, it is shown when either tab is visible.
 */
export async function hiddenNavHrefs(): Promise<string[]> {
  const records = await isFeatureVisible("dataRecords");
  return records ? [] : ["/data"];
}
