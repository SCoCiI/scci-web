// Bundles the API and its scripts (SPEC-0003 §3). Workspace packages such as @scci/shared ship
// TypeScript source, which Node cannot load from node_modules, so they are bundled in;
// third-party packages stay external and are installed in the image.
import { build } from "esbuild";
import { readdirSync } from "node:fs";

const scripts = readdirSync("scripts")
  .filter((f) => f.endsWith(".ts") && !["db-connection.ts", "maintenance.ts"].includes(f))
  .map((f) => `scripts/${f}`);

await build({
  entryPoints: ["src/server.ts", ...scripts],
  outdir: "dist",
  outbase: ".",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  packages: "external",
  alias: { "@scci/shared": "../../packages/shared/src" },
  sourcemap: true,
  logLevel: "warning",
});
