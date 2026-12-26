import { createConnection, type Connection } from "mariadb";

/** Root connection for database administration scripts (SPEC-0003 §11.2). */
export function rootConnection(): Promise<Connection> {
  const password = process.env.DB_ROOT_PASSWORD;
  if (!password) throw new Error("DB_ROOT_PASSWORD is required");
  return createConnection({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: "root",
    password,
    allowPublicKeyRetrieval: true,
  });
}

export const DB_NAME = "scci";
export const APP_USER = "scci_app";
export const MIGRATE_USER = "scci_migrate";

/** Backtick-quote a MySQL identifier. */
export const quoteId = (name: string): string => "`" + name.replaceAll("`", "``") + "`";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
