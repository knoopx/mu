import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../core/lib/lenses/command";
import { patchLens } from "./patch";
import type { LensInput } from "../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const PATCH = [
  "diff --git a/src/a.ts b/src/a.ts",
  "index 1111111..2222222 100644",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -1,3 +1,3 @@",
  " export const x = 1;",
  "-const y = 2;",
  "+const y = 3;",
  " export { x };",
  "diff --git a/src/b.ts b/src/b.ts",
  "index 3333333..4444444 100644",
  "--- a/src/b.ts",
  "+++ b/src/b.ts",
  "@@ -8,0 +9,2 @@",
  "+// a new note",
  "+export const z = 4;",
].join("\n");

describe("a patch", () => {
  test("a unified diff is the row the log already draws for a write, reached by reading", () => {
    const read = patchLens.read(input("jj diff --git", PATCH));

    expect(read?.caption).toBe(
      "2 files \u00b7 2 hunks \u00b7 +3 \u00b7 \u22121",
    );
    expect(read?.consumed).toBe(16);
    expect(read?.blocks[0]?.kind).toBe("patch");
  });

  test("a patch is believed where a diff command ran, and its header alone is proof", () => {
    expect(patchLens.match(input("git diff HEAD~1", PATCH))).toBeGreaterThan(
      0.9,
    );

    expect(
      patchLens.match(input("cat turn.patch", PATCH.slice(6))),
    ).toBeGreaterThan(0.55);
  });

  test("the reading stops at the first line that is not part of the patch", () => {
    const withFooter = PATCH + "\nOn branch main";
    expect(patchLens.read(input("git diff", withFooter))?.consumed).toBe(16);
  });

  test("a rule drawn between two runs is not a patch", () => {
    const notes = [
      "##### source [0] source · 349 lines",
      "$ cat src/a.ts && echo ==== && cat src/b.ts",
      "--- answer head",
      "| /**",
      "--- consumed 349 of 462 tone=-",
      "  quote src/a.ts: 24 lines",
    ].join("\n");

    expect(patchLens.match(input("cat notes.md", notes))).toBe(0);
    expect(patchLens.read(input("cat notes.md", notes))).toBeNull();
  });

  test("a search whose hits happen to quote a diff is still a search", () => {
    const filtered = [
      "--- a/src/plugins/vcs/components/RepoSource.tsx",
      "+++ b/src/plugins/vcs/components/RepoSource.tsx",
      "@@ -64,7 +64,6 @@",
      "@@ -91,8 +90,7 @@ changedFiles: (changeId) => loadChangedFiles(changeId)",
    ].join("\n");

    expect(
      patchLens.match(
        input("jj diff --git -r @ | grep -E '^(\\+\\+\\+|---|@@)'", filtered),
      ),
    ).toBe(0);
  });

  test("sides named with nothing changed between them are not a patch", () => {
    const empty = [
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      " export const x = 1;",
    ].join("\n");

    expect(patchLens.match(input("cat turn.patch", empty))).toBe(0);
  });
});
