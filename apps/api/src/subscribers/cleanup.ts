import type { Db } from "../lib/db.js";

/** Removes requests not confirmed within 7 days (PRD-0007 §2.2): their emails are not kept. */
export async function deleteExpiredRequests(db: Db, now = new Date()): Promise<number> {
  const { count } = await db.subscriber.deleteMany({
    where: { status: "pending", confirmExpiresAt: { lt: now } },
  });
  return count;
}
