import path from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Local development keeps its settings in the repository-root .env (SPEC-0003 §10).
if (process.env.NODE_ENV !== "production") {
  try {
    process.loadEnvFile(path.join(import.meta.dirname, "../../.env"));
  } catch {
    // No .env file.
  }
}

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
// Long-form content is MDX in the repository (ADR-0002 §2, ADR-0003 §9).
const withMDX = createMDX();

const nextConfig: NextConfig = {
  transpilePackages: ["@scci/shared"],
  poweredByHeader: false,
  // Self-contained server bundle for the production image (SPEC-0002 §3).
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
};

export default withNextIntl(withMDX(nextConfig));
