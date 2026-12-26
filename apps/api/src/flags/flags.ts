import {
  ALL_FLAGS_OFF,
  FEATURE_FLAGS,
  PREVIEW_COOKIE,
  verifyPreviewToken,
  type FeatureFlag,
  type FlagState,
} from "@scci/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "../lib/db.js";

/** Current state of every declared flag; flags without a record are off (ADR-0008 §2). */
export async function readFlags(db: Db): Promise<Record<FeatureFlag, FlagState>> {
  const rows = await db.featureFlag.findMany({ where: { key: { in: [...FEATURE_FLAGS] } } });
  const flags = { ...ALL_FLAGS_OFF };
  for (const row of rows) flags[row.key as FeatureFlag] = row.state;
  return flags;
}

export async function readPreviewGeneration(db: Db): Promise<number> {
  return (await db.previewState.findUnique({ where: { id: 1 } }))?.generation ?? 1;
}

function cookieValue(request: FastifyRequest, name: string): string | undefined {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

/**
 * Lets a request through only when the feature is visible to it (SPEC-0005 §5.3): on for
 * everyone, limited for testers with a valid preview cookie, otherwise 404 — also when the state
 * cannot be read.
 */
export function requireFlag(db: Db, previewSecret: string | undefined, key: FeatureFlag) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const notFound = () => reply.code(404).send({ error: { code: "NOT_FOUND", message: "not found" } });
    let state: FlagState;
    try {
      state = (await readFlags(db))[key];
    } catch {
      return notFound();
    }
    if (state === "on") return;
    if (state === "limited" && previewSecret) {
      const valid = await verifyPreviewToken(previewSecret, cookieValue(request, PREVIEW_COOKIE), {
        kind: "session",
        generation: await readPreviewGeneration(db),
      });
      if (valid) return;
    }
    return notFound();
  };
}
