// Turns an event exported with `export-event` into the skeleton of a custom past-event page
// (SPEC-0004 §12, PRD-0005 §7.3): content/events/<path>/event.ts, detail.ts and body/<locale>.mdx,
// the poster as the cover image, and the entries in content/events/index.ts and details.ts.
// Usage: pnpm --filter @scci/web event:scaffold <file.json> [--media-base <url>] [--force]
// Runs under plain Node 24 (type stripping), so imports name the .ts files.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PUBLIC_LOCALES } from "../../../packages/shared/src/locales.ts";
import {
  checkExport,
  detailTs,
  eventTs,
  mdxEscape,
  registerDetail,
  registerEvent,
  type Cover,
  type ExportedEvent,
} from "../src/lib/event-scaffold.ts";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "media-base": { type: "string", default: "https://media.scci.ie" },
    force: { type: "boolean", default: false },
  },
});
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};
const file = positionals[0] ?? fail("usage: event:scaffold <file.json> [--media-base <url>] [--force]");

// pnpm --filter runs in apps/web; read the file relative to where the command was typed.
const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
const e = JSON.parse(readFileSync(path, "utf8")) as ExportedEvent;
const problem = checkExport(e);
if (problem) fail(`${path}: ${problem}`);

const dir = join(web, "content/events", e.slug);
if (existsSync(dir) && !values.force) fail(`${dir} already exists (use --force to overwrite)`);
mkdirSync(join(dir, "body"), { recursive: true });

// The poster becomes the cover and hero image, served from public/ like other custom pages.
let cover: Cover | null = null;
if (e.poster) {
  const url = `${values["media-base"].replace(/\/$/, "")}/${e.poster.key}`;
  const res = await fetch(url);
  if (!res.ok) fail(`${url}: HTTP ${res.status}`);
  const images = join(web, "public/events", e.slug);
  mkdirSync(images, { recursive: true });
  writeFileSync(join(images, "cover.webp"), Buffer.from(await res.arrayBuffer()));
  cover = { src: `/events/${e.slug}/cover.webp`, width: e.poster.width, height: e.poster.height };
}

const locales = PUBLIC_LOCALES.map((l) => l.code);
writeFileSync(join(dir, "event.ts"), eventTs(e, locales, cover));
writeFileSync(join(dir, "detail.ts"), detailTs(e, locales, cover));
const bodies = locales.filter((l) => e.translations[l]);
for (const locale of bodies) {
  const body = e.translations[locale]?.body ?? "";
  writeFileSync(join(dir, "body", `${locale}.mdx`), `${mdxEscape(body).trim()}\n`);
}

const update = (name: string, change: (s: string, slug: string) => string) => {
  const target = join(web, "content/events", name);
  writeFileSync(target, change(readFileSync(target, "utf8"), e.slug));
};
update("index.ts", registerEvent);
update("details.ts", registerDetail);

console.log(`created ${dir}`);
console.log(`  detail pages: ${bodies.join(", ")}`);
console.log(`  list text in other languages copied from English (marked TODO)`);
if (!cover) console.log("  no poster: add a cover image (marked TODO)");
console.log("next: pnpm gen:event-slugs && pnpm format");
