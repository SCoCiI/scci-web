import { z } from "zod";

/** Runtime configuration, validated once at start-up (SPEC-0003 §10, §11). */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  /** Application account (no UPDATE/DELETE on audit_log). mysql://user:pass@host:3306/scci */
  DATABASE_URL: z.string().startsWith("mysql://"),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
