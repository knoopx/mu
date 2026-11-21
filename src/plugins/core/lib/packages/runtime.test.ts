import { fakeDisk } from "../../../../../test/disk";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import { RUNTIMES, runtimeAt } from "./runtime";

const folder = (files: readonly string[]): string => {
  const root = fakeDisk.folder("mu-project-runtime");
  for (const name of files) writeFileSync(join(root, name), "", "utf8");
  return root;
};

const runtimeOf = (files: readonly string[]): string =>
  runtimeAt(folder(files)).id;

describe("runtimeAt", () => {
  test("a bun folder is run by bun", () => {
    expect(runtimeOf(["bun.lock"])).toBe("bun");
    expect(runtimeOf(["bun.lockb"])).toBe("bun");
    expect(runtimeOf(["bunfig.toml"])).toBe("bun");
  });

  test("a folder that installed with npm is run by node", () => {
    expect(runtimeOf(["package-lock.json"])).toBe("node");
    expect(runtimeOf(["npm-shrinkwrap.json"])).toBe("node");
  });

  test("a folder that installed with another node manager is run by node", () => {
    expect(runtimeOf(["yarn.lock"])).toBe("node");
    expect(runtimeOf(["pnpm-lock.yaml"])).toBe("node");
  });

  test("a folder with no lockfile at all is run by node", () => {
    expect(runtimeOf([])).toBe("node");
  });

  test("bun wins when a folder carries both runtimes' files", () => {
    expect(runtimeOf(["package-lock.json", "bun.lock"])).toBe("bun");
    expect(runtimeOf(["yarn.lock", "bun.lockb"])).toBe("bun");
    expect(runtimeOf(["pnpm-lock.yaml", "bunfig.toml"])).toBe("bun");
  });

  test("there are two runtimes, and the folder is always spoken to as one", () => {
    expect(RUNTIMES.map((runtime) => runtime.id)).toEqual(["bun", "node"]);
  });

  test("every runtime speaks `<runtime> run <script>`", () => {
    const lines = ["bun.lock", "package-lock.json"].map((file) =>
      runtimeAt(folder([file])).runOf("dev"),
    );

    expect(lines).toEqual(["bun run dev", "npm run dev"]);
  });

  test("every runtime names how one of its tools is run with no script involved", () => {
    const argv = ["bun.lock", "package-lock.json"].map((file) =>
      runtimeAt(folder([file]))
        .toolOf("tsc")
        .join(" "),
    );

    expect(argv).toEqual(["bunx tsc", "npx tsc"]);
  });
});
