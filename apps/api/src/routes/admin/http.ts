import type { FastifyReply } from "fastify";
import type { z } from "zod";

/** Error responses in the shape of SPEC-0001 §5. */
export const sendError = (reply: FastifyReply, status: number, code: string, message = code) =>
  reply.code(status).send({ error: { code, message } });

/** Parses input with a shared zod schema; sends 400 and returns null when it does not match. */
export function parse<T extends z.ZodType>(
  reply: FastifyReply,
  schema: T,
  input: unknown,
): z.infer<T> | null {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  void sendError(
    reply,
    400,
    "VALIDATION_FAILED",
    result.error.issues.map((i) => i.path.join(".")).join(", "),
  );
  return null;
}
