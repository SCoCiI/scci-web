import { defineConfig } from "@playwright/test";

/**
 * Back-office end-to-end tests (SPEC-0003 §13): the API and the web app run together against
 * the local MySQL and Mailpit (docker-compose.dev.yml locally, service containers in CI).
 * Requires `pnpm build` and `pnpm db:migrate` first.
 */
const WEB_PORT = 3200;
const API_PORT = 4200;
export const ADMIN_URL = `http://admin.localhost:${WEB_PORT}`;

const shared = {
  ADMIN_ORIGIN: ADMIN_URL,
  ADMIN_HOST: `admin.localhost:${WEB_PORT}`,
  API_PORT: String(API_PORT),
  WEB_INTERNAL_URL: `http://127.0.0.1:${WEB_PORT}`,
  REVALIDATE_SECRET: "e2e-revalidate-secret-not-for-production",
  PREVIEW_SECRET: "e2e-preview-secret-not-for-production-1234",
  PUBLIC_ORIGIN: `http://localhost:${WEB_PORT}`,
};

export default defineConfig({
  testDir: "./e2e-admin",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: "playwright-report-admin" }]]
    : "list",
  use: { baseURL: ADMIN_URL, browserName: "chromium", locale: "zh-CN", trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: "pnpm --filter @scci/api exec tsx --env-file-if-exists=../../.env src/server.ts",
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      // Turnstile is not loaded in these tests (no site key below).
      env: { ...shared, TURNSTILE_SECRET_KEY: "disabled", PASSWORD_BREACH_CHECK: "off", NODE_ENV: "test" },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm exec next start -p ${WEB_PORT}`,
      url: `${ADMIN_URL}/login`,
      env: {
        ...shared,
        API_INTERNAL_URL: `http://127.0.0.1:${API_PORT}`,
        API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}`,
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
