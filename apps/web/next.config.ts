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
  // Fixed at build time (SPEC-0002 §3): pages rendered later, at request time or when a cached
  // page is regenerated, must still show the test-site banner. The runtime container does not
  // have the build argument.
  // SCCI_BUILD_ID (the commit) tells a preview cookie from an earlier deploy (SPEC-0005 §6.3).
  env: { SCCI_SITE_ENV: process.env.SCCI_SITE_ENV ?? "", SCCI_BUILD_ID: process.env.SCCI_BUILD_ID ?? "dev" },
  // Area outlines of the data page (SPEC-0008 §6): change only when the generator runs again.
  async headers() {
    return [{ source: "/geo/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] }];
  },
};

export default withNextIntl(withMDX(nextConfig));
