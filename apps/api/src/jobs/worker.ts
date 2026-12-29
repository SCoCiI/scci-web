import type { Job } from "../generated/prisma/client.js";
import type { Db } from "../lib/db.js";
import { claimJob, requeueStale, type JobType } from "./queue.js";

/**
 * The in-process worker loop (ADR-0004 §7, SPEC-0006 §4): one job at a time, polled every two
 * seconds. Failed jobs are retried with back-off and marked failed after five attempts.
 */

export type JobHandler = (job: Job) => Promise<void>;
const MAX_ATTEMPTS = 5;

export function startWorker(opts: {
  db: Db;
  handlers: Partial<Record<JobType, JobHandler>>;
  log: { info: (o: object, m: string) => void; warn: (o: object, m: string) => void };
  intervalMs?: number;
}): { stop: () => Promise<void>; runOnce: () => Promise<boolean> } {
  const { db, handlers, log } = opts;
  let stopped = false;
  let running: Promise<unknown> = Promise.resolve();

  /** Runs one due job if there is one. Returns whether a job was run. */
  async function runOnce(): Promise<boolean> {
    await requeueStale(db);
    const job = await claimJob(db);
    if (!job) return false;
    const handler = handlers[job.type as JobType];
    try {
      if (!handler) throw new Error(`no handler for ${job.type}`);
      await handler(job);
      await db.job.update({ where: { id: job.id }, data: { status: "done", lockedAt: null } });
    } catch (error) {
      const message = (error as Error).message.slice(0, 500);
      const failed = job.attempts >= MAX_ATTEMPTS;
      await db.job.update({
        where: { id: job.id },
        data: {
          status: failed ? "failed" : "queued",
          lockedAt: null,
          lastError: message,
          runAt: new Date(Date.now() + 2 ** job.attempts * 60_000),
        },
      });
      log.warn(
        { job: job.id, type: job.type, attempts: job.attempts, err: message },
        failed ? "job failed" : "job will retry",
      );
    }
    return true;
  }

  const loop = async () => {
    while (!stopped) {
      try {
        const worked = await (running = runOnce());
        if (worked) continue;
      } catch (error) {
        log.warn({ err: (error as Error).message }, "worker loop error");
      }
      await new Promise((r) => setTimeout(r, opts.intervalMs ?? 2000));
    }
  };
  void loop();

  return {
    runOnce,
    stop: async () => {
      stopped = true;
      await running.catch(() => undefined);
    },
  };
}
