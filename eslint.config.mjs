import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import globals from "globals";
import tseslint from "typescript-eslint";
import scci from "./tooling/eslint-plugin-scci/index.js";

const scoped = (configs, files) => configs.map((c) => ({ ...c, files }));

export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/.next/",
    "**/dist/",
    "**/coverage/",
    "**/playwright-report/",
    "**/test-results/",
    "**/next-env.d.ts",
    "apps/api/src/generated/",
  ]),

  // Repository scripts and tooling (plain Node ESM).
  {
    files: ["**/*.{js,mjs}"],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },

  // Shared TypeScript packages.
  {
    files: ["packages/**/*.ts"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
  },

  // Backend (Node).
  {
    files: ["apps/api/**/*.ts"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },

  // Next.js app.
  ...scoped(nextVitals, ["apps/web/**/*.{ts,tsx}"]),
  ...scoped(nextTs, ["apps/web/**/*.{ts,tsx}"]),
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    settings: { next: { rootDir: "apps/web" } },
    plugins: { scci },
    rules: {
      // RTL support (ADR-0003 §7).
      "scci/no-physical-direction": "error",
      // No cookies or browser storage written by our own code (ADR-0002 §6).
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: "Browser storage is not allowed (ADR-0002 §6)." },
        { name: "sessionStorage", message: "Browser storage is not allowed (ADR-0002 §6)." },
        { name: "indexedDB", message: "Browser storage is not allowed (ADR-0002 §6)." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "document", property: "cookie", message: "Cookies are not allowed (ADR-0002 §6)." },
        {
          object: "window",
          property: "localStorage",
          message: "Browser storage is not allowed (ADR-0002 §6).",
        },
        {
          object: "window",
          property: "sessionStorage",
          message: "Browser storage is not allowed (ADR-0002 §6).",
        },
      ],
    },
  },
]);
