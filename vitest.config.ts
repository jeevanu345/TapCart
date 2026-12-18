import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    projects: [
      {
        extends: true,
        test: {
          include: ["server/**/*.test.ts", "research/**/*.test.ts", "client/src/**/*.test.ts"],
          environment: "node",
        },
      },
      { extends: true, test: { include: ["client/src/**/*.test.tsx"], environment: "jsdom" } },
    ],
    env: { NODE_ENV: "test" },
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
