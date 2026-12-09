// The suite is `bun test`, and this is its door: arguments pass straight
// through. Files stand aside where the runner cannot take them, and each
// runs under the runner that can:
// - vitest-flavoured files build their seam with `vi.hoisted`, which bun's
//   compat has no answer for; vitest's config keeps the bun-flavoured files
//   (bun:sqlite, bun:test) out, so the two halves meet without overlap;
// - the UI tests need @gpuix/native's test renderer, which Linux builds do
//   not ship; there they stand aside too, and the screens rig is how this
//   build's pictures are verified.
import { spawnSync } from "node:child_process";
import { hasNativeTestRenderer } from "@gpuix/native/testing";

const VITEST_FLAVOURED = [
  "src/plugins/browser/tools/tools.test.ts",
  "src/plugins/code-quality/tools/tools.test.ts",
  "src/plugins/core/hooks/useTranscriptView.test.tsx",
  "src/plugins/core/test/panels.test.tsx",
  "src/plugins/memory/test/memoriesPanel.test.tsx",
  "src/plugins/memory/tools/probe.test.ts",
  "src/plugins/memory/tools/tools.test.ts",
  "src/plugins/web-fetch/tools/tools.test.ts",
  "src/plugins/web-search/tools/tools.test.ts",
];

const args = ["test", ...process.argv.slice(2)];
for (const file of VITEST_FLAVOURED)
  args.push("--path-ignore-patterns", file);
if (!hasNativeTestRenderer)
  for (const pattern of ["screens/**", "**/*.test.tsx"])
    args.push("--path-ignore-patterns", pattern);

const run = spawnSync(process.execPath, args, { stdio: "inherit" });
process.exit(run.status ?? 1);