import { describe, expect, test } from "bun:test";
import { changedFiles } from "adwaita-gpuix";

const PATCH = [
  "diff --git a/new.ts b/new.ts",
  "new file mode 100644",
  "index 0000000..1111111",
  "--- /dev/null",
  "+++ b/new.ts",
  "@@ -0,0 +1,2 @@",
  "+export const a = 1;",
  "+export const b = 2;",
  "diff --git a/old.ts b/old.ts",
  "index 2222222..3333333 100644",
  "--- a/old.ts",
  "+++ b/old.ts",
  "@@ -1,3 +1,3 @@",
  " context line",
  "-const x = 1;",
  "+const x = 2;",
  "-const y = 3;",
  " trailing context",
  "diff --git a/gone.ts b/gone.ts",
  "deleted file mode 100644",
  "index 4444444..0000000",
  "--- a/gone.ts",
  "+++ /dev/null",
  "@@ -1,1 +0,0 @@",
  "-const gone = true;",
  "",
].join("\n");

describe("a change's file list", () => {
  test("is answered by one diff, whatever the change touches", async () => {
    const asked: string[][] = [];
    const files = await changedFiles("abc123", async (args) => {
      asked.push(args);
      return PATCH;
    });
    expect(asked).toEqual([["-r", "abc123"]]);
    expect(files).toHaveLength(3);
  });

  test("carries the status and counts of each file, in path order", async () => {
    const files = await changedFiles("abc123", async () => PATCH);
    expect(files).toEqual([
      { path: "gone.ts", status: "D", insertions: 0, deletions: 1 },
      { path: "new.ts", status: "A", insertions: 2, deletions: 0 },
      { path: "old.ts", status: "M", insertions: 1, deletions: 2 },
    ]);
  });

  test("answers nothing when the change is empty", async () => {
    expect(await changedFiles("abc123", async () => "")).toEqual([]);
  });
});
