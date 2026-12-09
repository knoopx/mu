import { defineConfig, defineProject } from "vitest/config";
import { hasNativeTestRenderer } from "@gpuix/native/testing";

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

// Files that belong to `bun test` alone: bun:sqlite and bun:test are no
// modules vitest can resolve.
const BUN_ONLY = [
  "src/plugins/core/nu/test/caretSignal.test.ts",
  "src/plugins/core/nu/test/programGateway.test.ts",
  "src/plugins/guardrails/test/gate.test.ts",
  "src/plugins/memory/lib/schema.test.ts",
  "src/plugins/memory/lib/store.test.ts",
];

// The UI tests need @gpuix/native's test renderer, which Linux builds do not
// ship; there they stand aside, and the screens rig is how this build's
// pictures are verified.
const UNIT_EXCLUDE = hasNativeTestRenderer
  ? BUN_ONLY
  : [...BUN_ONLY, "**/*.test.tsx"];

const UNIT = defineProject({
  test: {
    ...SHARED,
    name: "unit",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts"],
    exclude: UNIT_EXCLUDE,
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
