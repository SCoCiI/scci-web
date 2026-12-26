import {
  hasPermission,
  isAdminLocale,
  isRole,
  ROLE_PERMISSIONS,
  type AdminLocale,
  type Permission,
  type Role,
} from "@scci/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Auth } from "./auth.js";
import { SESSION_MAX_AGE_DAYS } from "./auth.js";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  locale: AdminLocale;
  permissions: readonly Permission[];
  sessionId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    currentUser?: CurrentUser;
  }
}

const unauthorized = { error: { code: "UNAUTHORIZED", message: "sign in required" } };

function headersOf(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

/**
 * Resolves the signed-in user for /api/admin/* (SPEC-0003 §5.1). Enforces the 30-day absolute
 * session lifetime, which Better Auth does not provide, and rejects disabled accounts.
 */
export function requireUser(auth: Auth) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const result = await auth.api.getSession({ headers: headersOf(request) });
    if (!result) return reply.code(401).send(unauthorized);

    const { session, user } = result as typeof result & {
      user: { role?: unknown; locale?: unknown; banned?: boolean; status?: string };
    };
    const ageMs = Date.now() - new Date(session.createdAt).getTime();
    if (
      ageMs > SESSION_MAX_AGE_DAYS * 24 * 3600 * 1000 ||
      user.banned ||
      user.status !== "active" ||
      !isRole(user.role)
    ) {
      const ctx = await auth.$context;
      await ctx.internalAdapter.deleteSession(session.token);
      return reply.code(401).send(unauthorized);
    }

    request.currentUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      locale: isAdminLocale(user.locale) ? user.locale : "zh-Hans",
      permissions: ROLE_PERMISSIONS[user.role],
      sessionId: session.id,
    };
  };
}

/** Rejects the request unless the current user holds `permission` (ADR-0007 §5). */
export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.currentUser || !hasPermission(request.currentUser.role, permission)) {
      return reply.code(403).send({ error: { code: "FORBIDDEN", message: "permission required" } });
    }
  };
}
