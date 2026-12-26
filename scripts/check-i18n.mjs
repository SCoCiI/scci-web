// Checks that every locale message file has exactly the keys of en.json
// and the same ICU placeholders (ADR-0003 §5). Exits non-zero on any problem.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Public pages (20 locales) and the back office (zh-Hans, zh-Hant, en) are checked separately.
const dirs = ["apps/web/messages", "apps/web/messages/admin"];
let errors = 0;

function flatten(obj, prefix = "") {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, String(v)]],
  );
}
const placeholders = (s) =>
  [...s.matchAll(/\{\s*([a-zA-Z0-9_]+)/g)]
    .map((m) => m[1])
    .sort()
    .join(",");

for (const dir of dirs) {
  const base = new Map(flatten(JSON.parse(readFileSync(join(dir, "en.json"), "utf8"))));
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "en.json")) {
    const msgs = new Map(flatten(JSON.parse(readFileSync(join(dir, file), "utf8"))));
    for (const [key, value] of base) {
      if (!msgs.has(key)) {
        console.error(`${dir}/${file}: missing key "${key}"`);
        errors++;
      } else if (placeholders(msgs.get(key)) !== placeholders(value)) {
        console.error(`${dir}/${file}: placeholder mismatch in "${key}"`);
        errors++;
      }
    }
    for (const key of msgs.keys()) {
      if (!base.has(key)) {
        console.error(`${dir}/${file}: extra key "${key}" not in en.json`);
        errors++;
      }
    }
  }
}

if (errors) {
  console.error(`\n${errors} i18n problem(s) found.`);
  process.exit(1);
}
console.log("i18n check passed.");
