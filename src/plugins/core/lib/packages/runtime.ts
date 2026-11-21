import { existsSync } from "node:fs";
import { join } from "node:path";

export type RuntimeId = "bun" | "node";

export interface ProjectRuntime {
  id: RuntimeId;

  lockfiles: readonly string[];

  runOf(script: string): string;

  toolOf(binary: string): string[];
}

export const RUNTIMES: readonly ProjectRuntime[] = [
  {
    id: "bun",
    lockfiles: ["bun.lockb", "bun.lock", "bunfig.toml"],
    runOf: (script) => `bun run ${script}`,
    toolOf: (binary) => ["bunx", binary],
  },
  {
    id: "node",
    lockfiles: [
      "package-lock.json",
      "npm-shrinkwrap.json",
      "yarn.lock",
      "pnpm-lock.yaml",
    ],
    runOf: (script) => `npm run ${script}`,
    toolOf: (binary) => ["npx", binary],
  },
];

const FALLBACK: ProjectRuntime = RUNTIMES[RUNTIMES.length - 1]!;

export function runtimeAt(root: string): ProjectRuntime {
  for (const runtime of RUNTIMES)
    if (runtime.lockfiles.some((file) => existsSync(join(root, file))))
      return runtime;
  return FALLBACK;
}
