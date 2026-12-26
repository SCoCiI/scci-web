import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./lib/db.js";

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const app = await buildApp({ db });

const shutdown = async () => {
  await app.close();
  await db.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

await app.listen({ host: "0.0.0.0", port: config.API_PORT });
