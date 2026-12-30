import {
  areasQuery,
  CONSTITUENCY_VERSION,
  EXPORT_MAX_ROWS,
  getConstituency,
  INCIDENT_LABELS,
  incidentFiltersSchema,
  incidentInputSchema,
  listIncidentsQuery,
  saveIncidentSchema,
  victimLabel,
  type AdminLocale,
  type AgeBand,
  type IncidentFilters,
  type IncidentInput,
} from "@scci/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Auth } from "../../auth/auth.js";
import { requirePermission, requireUser } from "../../auth/session.js";
import { writeAudit, type AuditAction } from "../../audit/audit.js";
import type { AgeBand as DbAgeBand, IncidentCategory, Prisma } from "../../generated/prisma/client.js";
import { decryptNarrative, encryptNarrative } from "../../incidents/crypto.js";
import { toCsv } from "../../incidents/csv.js";
import type { Db } from "../../lib/db.js";
import { newId } from "../../lib/id.js";
import { parse, sendError } from "./http.js";

/** Incident records, A4 (PRD-0009, SPEC-0007 §7.1). */

interface Deps {
  db: Db;
  auth: Auth;
  /** Narrative encryption key (SPEC-0007 §3). */
  key: Buffer;
}

// Prisma enum identifiers cannot start with a digit; the database values are "0_12" etc.
const toDbAge = (a: AgeBand) => (a === "unknown" ? "unknown" : `a${a}`) as DbAgeBand;
const fromDbAge = (a: DbAgeBand) => (a === "unknown" ? "unknown" : a.slice(1)) as AgeBand;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const detailInclude = {
  types: { select: { categoryId: true } },
  victims: { orderBy: { position: "asc" } },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.IncidentInclude;
type IncidentWithDetail = Prisma.IncidentGetPayload<{ include: typeof detailInclude }>;

function whereOf(f: IncidentFilters): Prisma.IncidentWhereInput {
  const where: Prisma.IncidentWhereInput = {};
  if (f.from || f.to) {
    where.occurredOn = {
      ...(f.from ? { gte: new Date(f.from) } : {}),
      ...(f.to ? { lte: new Date(f.to) } : {}),
    };
  }
  for (const k of [
    "county",
    "constituency",
    "placeTypeId",
    "reportedToGarda",
    "injury",
    "racistConduct",
  ] as const) {
    if (f[k]) Object.assign(where, { [k]: f[k] });
  }
  if (f.typeId) where.types = { some: { categoryId: f.typeId } };
  return where;
}

const nameIn = (c: Pick<IncidentCategory, "nameZhHans" | "nameZhHant" | "nameEn">, locale: AdminLocale) =>
  locale === "zh-Hans" ? c.nameZhHans : locale === "zh-Hant" ? c.nameZhHant : c.nameEn;

const EXPORT_HEADERS: Record<AdminLocale, string[]> = {
  "zh-Hans": [
    "编号",
    "发生日期",
    "时段",
    "郡",
    "国会选区",
    "城镇/区域",
    "场所类型",
    "事件类型",
    "种族歧视言行",
    "受伤情况",
    "是否报警",
    "受害者",
    "加害者人数",
    "加害者年龄",
    "信息来源",
    "来源链接",
    "事件经过",
    "录入人",
    "录入时间",
    "最后修改时间",
  ],
  "zh-Hant": [
    "編號",
    "發生日期",
    "時段",
    "郡",
    "國會選區",
    "城鎮/區域",
    "場所類型",
    "事件類型",
    "種族歧視言行",
    "受傷情況",
    "是否報警",
    "受害者",
    "加害者人數",
    "加害者年齡",
    "資訊來源",
    "來源連結",
    "事件經過",
    "錄入人",
    "錄入時間",
    "最後修改時間",
  ],
  en: [
    "ID",
    "Date",
    "Time of day",
    "County",
    "Constituency",
    "Town / area",
    "Place",
    "Incident types",
    "Racist conduct",
    "Injury",
    "Reported to Garda",
    "Victims",
    "Perpetrators",
    "Perpetrator age",
    "Source",
    "Source links",
    "Narrative",
    "Recorded by",
    "Recorded at",
    "Last changed",
  ],
};

export const incidentsRoutes: FastifyPluginAsync<Deps> = async (app, { db, auth, key }) => {
  app.addHook("preHandler", requireUser(auth));
  app.addHook("preHandler", requirePermission("incident:read"));

  const actorOf = (request: FastifyRequest) => request.currentUser!;
  const audit = (
    request: FastifyRequest,
    action: AuditAction,
    targetId: string | null,
    changedFields?: string[],
  ) => ({
    actorId: actorOf(request).id,
    actorLabel: actorOf(request).name,
    ip: request.ip,
    userAgent: request.headers["user-agent"],
    action,
    targetType: "incident" as const,
    targetId,
    changedFields,
  });

  /**
   * Categories must exist and be of the right kind. New choices must be active; options the record
   * already had may stay even after an admin deactivated them (SPEC-0007 §6).
   */
  async function categoriesOk(reply: FastifyReply, input: IncidentInput, before?: IncidentWithDetail) {
    const ids = [...new Set([input.placeTypeId, input.sourceId, ...input.typeIds])];
    const rows = await db.incidentCategory.findMany({ where: { id: { in: ids } } });
    const byId = new Map(rows.map((c) => [c.id, c]));
    const kept = new Set(
      before ? [before.placeTypeId, before.sourceId, ...before.types.map((t) => t.categoryId)] : [],
    );
    const ok = (id: string, kind: IncidentCategory["kind"]) => {
      const c = byId.get(id);
      return Boolean(c && c.kind === kind && (c.active || kept.has(id)));
    };
    const field = !ok(input.placeTypeId, "place_type")
      ? "placeTypeId"
      : !ok(input.sourceId, "source")
        ? "sourceId"
        : input.typeIds.find((t) => !ok(t, "incident_type"))
          ? "typeIds"
          : null;
    if (field) void sendError(reply, 400, "INVALID_CATEGORY", field);
    return !field;
  }

  const scalarData = (input: IncidentInput) => ({
    occurredOn: new Date(input.occurredOn),
    timeOfDay: input.timeOfDay,
    county: input.county,
    constituency: input.constituency,
    constituencyVersion: CONSTITUENCY_VERSION,
    area: input.area,
    placeTypeId: input.placeTypeId,
    sourceId: input.sourceId,
    racistConduct: input.racistConduct,
    injury: input.injury,
    reportedToGarda: input.reportedToGarda,
    perpetratorCount: input.perpetratorCount,
    perpetratorAge: input.perpetratorAge,
    sourceLinks: input.sourceLinks,
    narrativeEncrypted: encryptNarrative(key, input.narrative),
  });
  const victimRows = (incidentId: string, input: IncidentInput) =>
    input.victims.map((v, position) => ({
      id: newId(),
      incidentId,
      position,
      ageBand: toDbAge(v.ageBand),
      gender: v.gender,
    }));

  const toInput = (i: IncidentWithDetail): IncidentInput => ({
    occurredOn: ymd(i.occurredOn),
    timeOfDay: i.timeOfDay,
    county: i.county as IncidentInput["county"],
    constituency: i.constituency,
    area: i.area,
    placeTypeId: i.placeTypeId,
    sourceId: i.sourceId,
    typeIds: i.types.map((t) => t.categoryId),
    racistConduct: i.racistConduct,
    injury: i.injury,
    reportedToGarda: i.reportedToGarda,
    perpetratorCount: i.perpetratorCount,
    perpetratorAge: i.perpetratorAge,
    victims: i.victims.map((v) => ({ ageBand: fromDbAge(v.ageBand), gender: v.gender })),
    sourceLinks: i.sourceLinks as string[],
    narrative: decryptNarrative(key, i.narrativeEncrypted),
  });

  const detail = (i: IncidentWithDetail) => ({
    id: i.id,
    version: i.version,
    ...toInput(i),
    constituencyVersion: i.constituencyVersion,
    createdBy: i.createdBy,
    updatedBy: i.updatedBy,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  });

  /** Field names that changed (never values, ADR-0004 §6). */
  function changedFields(before: IncidentInput, after: IncidentInput): string[] {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const sorted = (ids: string[]) => [...ids].sort();
    return (Object.keys(before) as (keyof IncidentInput)[]).filter((k) =>
      k === "typeIds" ? !same(sorted(before.typeIds), sorted(after.typeIds)) : !same(before[k], after[k]),
    );
  }

  const load = (id: string) => db.incident.findUnique({ where: { id }, include: detailInclude });

  app.get("/api/admin/incidents", async (request, reply) => {
    const q = parse(reply, listIncidentsQuery, request.query);
    if (!q) return;
    const where = whereOf(q);
    const [total, rows] = await Promise.all([
      db.incident.count({ where }),
      db.incident.findMany({
        where,
        orderBy: [{ occurredOn: "desc" }, { id: "desc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { types: { select: { categoryId: true } }, createdBy: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((i) => ({
        id: i.id,
        occurredOn: ymd(i.occurredOn),
        county: i.county,
        constituency: i.constituency,
        area: i.area,
        typeIds: i.types.map((t) => t.categoryId),
        injury: i.injury,
        reportedToGarda: i.reportedToGarda,
        createdBy: i.createdBy,
        updatedAt: i.updatedAt,
      })),
    };
  });

  app.post(
    "/api/admin/incidents",
    { preHandler: requirePermission("incident:write") },
    async (request, reply) => {
      const input = parse(reply, incidentInputSchema, request.body);
      if (!input || !(await categoriesOk(reply, input))) return;
      const id = newId();
      const actor = actorOf(request);
      await db.$transaction(async (tx) => {
        await tx.incident.create({
          data: {
            id,
            ...scalarData(input),
            createdById: actor.id,
            updatedById: actor.id,
            types: { create: input.typeIds.map((categoryId) => ({ categoryId })) },
          },
        });
        await tx.incidentVictim.createMany({ data: victimRows(id, input) });
        await writeAudit(tx, audit(request, "incident.created", id));
      });
      return reply.code(201).send(detail((await load(id))!));
    },
  );

  /** Towns and areas used before in a county, most used first, for suggestions in the form. */
  app.get(
    "/api/admin/incidents/areas",
    { preHandler: requirePermission("incident:write") },
    async (request, reply) => {
      const q = parse(reply, areasQuery, request.query);
      if (!q) return;
      const rows = await db.incident.groupBy({
        by: ["area"],
        where: { county: q.county, area: { not: null } },
        _count: { area: true },
        orderBy: { _count: { area: "desc" } },
        take: 50,
      });
      return { items: rows.map((r) => r.area!) };
    },
  );

  app.get(
    "/api/admin/incidents/export",
    { preHandler: requirePermission("incident:export") },
    async (request, reply) => {
      const filters = parse(reply, incidentFiltersSchema, request.query);
      if (!filters) return;
      const where = whereOf(filters);
      const count = await db.incident.count({ where });
      if (count > EXPORT_MAX_ROWS) return sendError(reply, 400, "EXPORT_TOO_LARGE");
      const [rows, categories] = await Promise.all([
        db.incident.findMany({
          where,
          orderBy: [{ occurredOn: "desc" }, { id: "desc" }],
          include: detailInclude,
        }),
        db.incidentCategory.findMany(),
      ]);
      const locale = actorOf(request).locale;
      const labels = INCIDENT_LABELS[locale];
      const category = new Map(categories.map((c) => [c.id, nameIn(c, locale)]));
      const csv = toCsv([
        EXPORT_HEADERS[locale],
        ...rows.map((r) => {
          const i = toInput(r);
          return [
            r.id,
            i.occurredOn,
            labels.timeOfDay[i.timeOfDay],
            labels.counties[i.county],
            getConstituency(i.constituency)?.name ?? i.constituency,
            i.area,
            category.get(i.placeTypeId),
            i.typeIds.map((t) => category.get(t)).join("; "),
            labels.yesNoUnknown[i.racistConduct],
            labels.injury[i.injury],
            labels.reported[i.reportedToGarda],
            i.victims.map((v) => victimLabel(labels, v)).join("; "),
            labels.perpetratorCount[i.perpetratorCount],
            labels.perpetratorAge[i.perpetratorAge],
            category.get(i.sourceId),
            i.sourceLinks.join("; "),
            i.narrative,
            r.createdBy.name,
            r.createdAt.toISOString(),
            r.updatedAt.toISOString(),
          ];
        }),
      ]);
      // Filters are not personal data, so they are recorded with the count (SPEC-0007 §8).
      await writeAudit(
        db,
        audit(request, "incident.exported", null, [
          ...Object.entries(filters)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => `${k}:${v}`),
          `rows:${rows.length}`,
        ]),
      );
      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", `attachment; filename="scci-incidents-${ymd(new Date())}.csv"`)
        .header("cache-control", "no-store")
        .send(csv);
    },
  );

  app.get("/api/admin/incidents/:id", async (request, reply) => {
    const incident = await load((request.params as { id: string }).id);
    if (!incident) return sendError(reply, 404, "NOT_FOUND");
    return detail(incident);
  });

  app.put(
    "/api/admin/incidents/:id",
    { preHandler: requirePermission("incident:write") },
    async (request, reply) => {
      const before = await load((request.params as { id: string }).id);
      if (!before) return sendError(reply, 404, "NOT_FOUND");
      const input = parse(reply, saveIncidentSchema, request.body);
      if (!input || !(await categoriesOk(reply, input, before))) return;
      const changed = changedFields(toInput(before), input);
      const updated = await db.$transaction(async (tx) => {
        const { count } = await tx.incident.updateMany({
          where: { id: before.id, version: input.version },
          data: { ...scalarData(input), version: { increment: 1 }, updatedById: actorOf(request).id },
        });
        if (count === 0) return false;
        await tx.incidentTypeLink.deleteMany({ where: { incidentId: before.id } });
        await tx.incidentTypeLink.createMany({
          data: input.typeIds.map((categoryId) => ({ incidentId: before.id, categoryId })),
        });
        await tx.incidentVictim.deleteMany({ where: { incidentId: before.id } });
        await tx.incidentVictim.createMany({ data: victimRows(before.id, input) });
        if (changed.length) await writeAudit(tx, audit(request, "incident.updated", before.id, changed));
        return true;
      });
      if (!updated) return sendError(reply, 409, "INCIDENT_CONFLICT");
      return detail((await load(before.id))!);
    },
  );

  app.delete(
    "/api/admin/incidents/:id",
    { preHandler: requirePermission("incident:delete") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const deleted = await db.$transaction(async (tx) => {
        const { count } = await tx.incident.deleteMany({ where: { id } });
        if (count) await writeAudit(tx, audit(request, "incident.deleted", id));
        return count > 0;
      });
      if (!deleted) return sendError(reply, 404, "NOT_FOUND");
      return { ok: true };
    },
  );
};
