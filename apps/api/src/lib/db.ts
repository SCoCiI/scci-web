import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client.js";

/**
 * Prisma client over the MariaDB driver, which also speaks to MySQL.
 * - MySQL 8 uses caching_sha2_password; inside the Docker network there is no TLS, so the
 *   driver must be allowed to fetch the server's public key.
 */
export function createDb(databaseUrl: string): PrismaClient {
  const url = new URL(databaseUrl);
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    allowPublicKeyRetrieval: true,
    connectionLimit: 5,
    connectTimeout: 2000,
  });
  return new PrismaClient({ adapter });
}

export type Db = PrismaClient;
