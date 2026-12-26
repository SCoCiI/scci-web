import path from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
// Long-form content is MDX in the repository (ADR-0002 §2, ADR-0003 §9).
const withMDX = createMDX();

const nextConfig: NextConfig = {
  transpilePackages: ["@scci/shared"],
  poweredByHeader: false,
  // Self-contained server bundle for the production image (SPEC-0002 §3).
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Local development only: forward /api/* to the Fastify server so pages and API share an
  // origin, as Nginx does in production (SPEC-0003 §10).
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    const target = `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;
    return [{ source: "/api/:path*", destination: `${target}/api/:path*` }];
  },
};

export default withNextIntl(withMDX(nextConfig));
