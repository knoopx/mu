import { defineConfig, defineProject } from "vitest/config";

const SHARED = {
  environment: "node" as const,
  globals: false,
  setupFiles: ["./test/setup.ts"],
  // Every test file gets a fresh module graph, so a stub one file installs cannot
  // reach the next, and no file leaves state behind for another to trip over.
  isolate: true,
  pool: "forks" as const,
  testTimeout: 20_000,
  hookTimeout: 20_000,
};

const UNIT = defineProject({
  test: {
    ...SHARED,
    name: "unit",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts"],
  },
});

const SCREENS = defineProject({
  test: {
    ...SHARED,
    name: "screens",
    include: ["screens/**/*.test.tsx"],
  },
});

export default defineConfig({ test: { projects: [UNIT, SCREENS] } });
