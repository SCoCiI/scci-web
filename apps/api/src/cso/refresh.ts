import { CSO_VIEW_TABLES, CSO_VIEWS, type AdminLocale, type CsoView } from "@scci/shared";
import type { FastifyBaseLogger } from "fastify";
import type { Db } from "../lib/db.js";
import type { Mailer } from "../mail/mailer.js";
import { render, templates } from "../mail/templates.js";
import { CsoFetchError, type FetchTable } from "./client.js";
import { CsoParseError, Cube } from "./jsonstat.js";
import { buildView } from "./views.js";

/**
 * Keeps the CSO sections of the public data tab up to date (SPEC-0009 §5.2–§5.3): once a day,
 * every section older than 30 days is fetched again and replaced as a whole.
 */

const MAX_AGE_MS = 30 * 24 * 3600_000;
const CHECK_EVERY_MS = 24 * 3600_000;
const FIRST_CHECK_MS = 60_000;
const ALERT_EVERY_MS = 7 * 24 * 3600_000;
/** Pause between sections, to go easy on the CSO. */
const PAUSE_MS = 5_000;

export interface RefreshDeps {
  db: Db;
  fetchTable: FetchTable;
  mailer: Mailer;
  log: FastifyBaseLogger;
  now?: () => Date;
  pause?: (ms: number) => Promise<void>;
}

export type RefreshOutcome = "ok" | "skipped" | "fetch_failed" | "parse_failed";

/** Fetches and stores one section. The stored data is only replaced when everything succeeded. */
export async function refreshView(deps: RefreshDeps, view: CsoView): Promise<RefreshOutcome> {
  const { db, log } = deps;
  const now = deps.now?.() ?? new Date();
  const codes = CSO_VIEW_TABLES[view];
  try {
    const tables: Record<string, Cube> = {};
    for (const code of codes) tables[code] = new Cube(code, await deps.fetchTable(code));
    const data = buildView(view, tables);
    const sourceUpdated = new Date(Math.max(...Object.values(tables).map((t) => t.updated.getTime())));
    const json = data as object;
    await db.csoView.upsert({
      where: { key: view },
      create: { key: view, data: json, sourceUpdated, fetchedAt: now },
      update: { data: json, sourceUpdated, fetchedAt: now, failedAt: null, error: null },
    });
    log.info({ view, sourceUpdated }, "CSO section refreshed");
    return "ok";
  } catch (error) {
    if (error instanceof CsoFetchError) {
      await recordFailure(db, view, now, error.code);
      log.warn(
        { view, table: error.table, code: error.code },
        "CSO fetch failed; keeping the stored section",
      );
      return "fetch_failed";
    }
    if (error instanceof CsoParseError) {
      await recordFailure(db, view, now, `parse:${error.message}`.slice(0, 200));
      log.error({ view, table: error.table, detail: error.detail }, "CSO table could not be read");
      await alert(deps, view, error, now);
      return "parse_failed";
    }
    throw error;
  }
}

async function recordFailure(db: Db, view: CsoView, at: Date, error: string) {
  // Stored data, if any, stays as it is.
  await db.csoView.upsert({
    where: { key: view },
    create: { key: view, failedAt: at, error },
    update: { failedAt: at, error },
  });
}

/** Tells every Super Admin that a developer is needed, at most once a week per section. */
async function alert(deps: RefreshDeps, view: CsoView, error: CsoParseError, now: Date) {
  const { db, log } = deps;
  const row = await db.csoView.findUnique({ where: { key: view }, select: { alertedAt: true } });
  if (row?.alertedAt && now.getTime() - row.alertedAt.getTime() < ALERT_EVERY_MS) return;
  const admins = await db.user.findMany({
    where: { role: "super_admin", status: "active", banned: false, anonymizedAt: null },
    select: { email: true, locale: true },
  });
  if (!admins.length) {
    log.error({ view }, "no Super Admin to tell about the CSO failure");
    return;
  }
  for (const admin of admins) {
    const locale = admin.locale as AdminLocale;
    try {
      await deps.mailer({
        to: admin.email,
        ...render(
          locale,
          templates.csoParseFailed(locale, { view, table: error.table, detail: error.detail }),
        ),
      });
    } catch (e) {
      log.warn({ err: (e as Error).message }, "CSO failure alert not sent");
    }
  }
  await db.csoView.update({ where: { key: view }, data: { alertedAt: now } });
}

/** Refreshes every section that is missing or older than 30 days, one after another. */
export async function refreshDue(deps: RefreshDeps): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const rows = await deps.db.csoView.findMany({ select: { key: true, fetchedAt: true } });
  const fetched = new Map(rows.map((r) => [r.key, r.fetchedAt]));
  const due = CSO_VIEWS.filter((v) => {
    const at = fetched.get(v);
    return !at || now.getTime() - at.getTime() >= MAX_AGE_MS;
  });
  const pause = deps.pause ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  for (const [i, view] of due.entries()) {
    if (i > 0) await pause(PAUSE_MS);
    await refreshView(deps, view);
  }
}

export function startCsoRefresh(deps: RefreshDeps): { stop: () => void } {
  const run = () =>
    refreshDue(deps).catch((error: unknown) =>
      deps.log.error({ err: (error as Error).message }, "CSO refresh failed"),
    );
  const first = setTimeout(run, FIRST_CHECK_MS);
  const daily = setInterval(run, CHECK_EVERY_MS);
  first.unref();
  daily.unref();
  return {
    stop: () => {
      clearTimeout(first);
      clearInterval(daily);
    },
  };
}
