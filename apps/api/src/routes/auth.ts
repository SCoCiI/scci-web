import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Auth } from "../auth/auth.js";

/**
 * The Better Auth endpoints reachable over HTTP (SPEC-0003 §7). Everything else Better Auth
 * offers (sign-up, TOTP, trusted devices, profile updates that bypass the audit log …) is 404.
 */
export const ALLOWED_AUTH_PATHS = new Set([
  "/sign-in/email",
  "/sign-out",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
  "/request-password-reset",
  "/reset-password",
  "/change-password",
  "/list-sessions",
  "/revoke-session",
]);

/** Builds a Fetch Request from a Fastify request (Better Auth speaks the Fetch API). */
export function toFetchRequest(request: FastifyRequest, origin: string): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  // Nginx sets X-Real-IP from CF-Connecting-IP; fall back to the socket address locally.
  if (!headers.has("x-real-ip")) headers.set("x-real-ip", request.ip);
  const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body !== undefined;
  return new Request(new URL(request.url, origin), {
    method: request.method,
    headers,
    body: hasBody ? JSON.stringify(request.body) : undefined,
  });
}

/** Copies a Fetch Response (status, headers including every Set-Cookie, body) to Fastify. */
export async function sendFetchResponse(reply: FastifyReply, response: Response): Promise<FastifyReply> {
  reply.status(response.status);
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie" && name !== "content-length") reply.header(name, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) reply.header("set-cookie", cookies);
  return reply.send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
}

export const authRoutes: FastifyPluginAsync<{ auth: Auth; origin: string }> = async (
  app,
  { auth, origin },
) => {
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    handler: async (request, reply) => {
      const path = new URL(request.url, origin).pathname.replace(/^\/api\/auth/, "");
      if (!ALLOWED_AUTH_PATHS.has(path)) {
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "not found" } });
      }
      return sendFetchResponse(reply, await auth.handler(toFetchRequest(request, origin)));
    },
  });
};
