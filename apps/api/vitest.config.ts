import { defineConfig } from "vitest/config";

// API tests run against a real MySQL (docker-compose.dev.yml locally, a service container in CI).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    fileParallelism: false,
  },
});
