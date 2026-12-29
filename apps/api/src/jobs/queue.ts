import type { Prisma } from "../generated/prisma/client.js";
import type { Db } from "../lib/db.js";
import { newId } from "../lib/id.js";

/**
 * Background jobs in a MySQL table (ADR-0004 §7, SPEC-0006 §4). Claiming uses
 * SELECT … FOR UPDATE SKIP LOCKED, so a job is never taken twice, even by several processes.
 */

export type JobType = "push.send";
type Client = Db | Prisma.TransactionClient;

export async function enqueueJob(
  db: Client,
  type: JobType,
  payload: Prisma.InputJsonValue,
  runAt = new Date(),
) {
  return db.job.create({ data: { id: newId(), type, payload, runAt } });
}

/** Takes the next due job and marks it running, or returns null. */
export async function claimJob(db: Db) {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM job WHERE status = 'queued' AND runAt <= NOW(3)
      ORDER BY runAt LIMIT 1 FOR UPDATE SKIP LOCKED`;
    const id = rows[0]?.id;
    if (!id) return null;
    return tx.job.update({
      where: { id },
      data: { status: "running", lockedAt: new Date(), attempts: { increment: 1 } },
    });
  });
}

/** Keeps a long job's lock fresh so it is not mistaken for an interrupted one. */
export const touchJob = (db: Db, id: string) =>
  db.job.update({ where: { id }, data: { lockedAt: new Date() } });

/** Jobs left running by a process that stopped are queued again. */
export async function requeueStale(db: Db, olderThanMs = 10 * 60_000) {
  const { count } = await db.job.updateMany({
    where: { status: "running", lockedAt: { lt: new Date(Date.now() - olderThanMs) } },
    data: { status: "queued", lockedAt: null },
  });
  return count;
}
