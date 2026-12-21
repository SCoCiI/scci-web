import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
// Long-form content is MDX in the repository (ADR-0002 §2, ADR-0003 §9).
const withMDX = createMDX();

const nextConfig: NextConfig = {
  transpilePackages: ["@scci/shared"],
  poweredByHeader: false,
};

export default withNextIntl(withMDX(nextConfig));
