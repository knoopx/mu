import { describe, expect, test } from "bun:test";

import { changeLens } from "./change";
import { patchLens } from "./patch";
import { lexicalShapeOf } from "../../core/lib/lenses/command";
import type { LensInput } from "../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const MODIFIED = [
  "Modified regular file src/plugins/lenses/lib/engine.ts:",
  "    ...",
  '  60   60: import { patchLens } from "./lenses/patch";',
  '       61: import { pathsLens } from "./lenses/paths";',
  '  61   62: import { searchLens } from "./lenses/search";',
  "    ...",
  "  69     :  * header; a listing before a table, because `ls -l` has nine columns and no header to",
  "  70     :  * find; a checklist before a table, because a verdict column has no header either and it",
  "       70:  * header; a listing before a path list, because `ls -l` answers with nine columns and",
  "  71   74:  * first line is one of the answers rather than the name of a column; a table before the",
].join("\n");

const ADDED = [
  "Added regular file src/plugins/core/lib/board/layout.ts:",
  "        1: /**",
  "        2:  * The arithmetic of the pane: how tall it is, and how tall it may be made.",
].join("\n");

const REMOVED = [
  "Removed regular file agent/skills/meta/syntax/bash-if-end-not-fi.md:",
  "   1     : ---",
  "   2     : name: bash-if-end-not-fi",
].join("\n");

const patchText = (command: string, text: string, at = 0): string => {
  const read = changeLens.read(input(command, text));
  const block = read?.blocks[at];
  if (block?.kind !== "patch") throw new Error("expected a patch");
  return block.patch;
};

describe("a change in jj's own form", () => {
  test("the two sides of a line become the diff they are showing", () => {
    const patch = patchText("jj diff -r @-", MODIFIED);

    expect(patch.split("\n").slice(0, 5)).toEqual([
      "--- a/src/plugins/lenses/lib/engine.ts",
      "+++ b/src/plugins/lenses/lib/engine.ts",
      "@@ -60,2 +60,3 @@",
      ' import { patchLens } from "./lenses/patch";',
      '+import { pathsLens } from "./lenses/paths";',
    ]);

    expect(patch).toContain("@@ -69,3 +70,2 @@");
    expect(patch).toContain(
      "- * header; a listing before a table, because `ls -l` has nine columns and no header to",
    );
    expect(changeLens.read(input("jj diff -r @-", MODIFIED))?.caption).toBe(
      "1 file · +2 · \u22122",
    );
  });

  test("the hunk header carries the numbers jj printed, not numbers counted afterwards", () => {
    const patch = patchText("jj diff -r @-", MODIFIED);
    const hunk = patch.split("\n")[2] ?? "";

    expect(hunk).toBe("@@ -60,2 +60,3 @@");
  });

  test("a file the change made has no old side, and one it removed has no new side", () => {
    expect(patchText("jj diff", ADDED).split("\n").slice(0, 3)).toEqual([
      "--- /dev/null",
      "+++ b/src/plugins/core/lib/board/layout.ts",
      "@@ -0,0 +1,2 @@",
    ]);
    expect(changeLens.read(input("jj diff", ADDED))?.caption).toBe(
      "1 file · +2",
    );

    expect(patchText("jj diff", REMOVED).split("\n").slice(0, 3)).toEqual([
      "--- a/agent/skills/meta/syntax/bash-if-end-not-fi.md",
      "+++ /dev/null",
      "@@ -1,2 +0,0 @@",
    ]);
    expect(changeLens.read(input("jj diff", REMOVED))?.caption).toBe(
      "1 file · \u22122",
    );
  });

  test("one jj diff prints several files, and each is its own change", () => {
    const read = changeLens.read(
      input("jj diff", `${MODIFIED}\n${ADDED}\n${REMOVED}`),
    );
    expect(read?.caption).toBe("3 files · +4 · \u22124");
    expect(read?.blocks).toHaveLength(3);
    expect(read?.consumed).toBe(
      `${MODIFIED}\n${ADDED}\n${REMOVED}`.split("\n").length,
    );
  });

  test("an elision that names what the hunk stands under does not end the reading", () => {
    const withBreadcrumb = [
      "Modified regular file src/plugins/shell/hooks/useShellPanel.ts:",
      "    ...    export function useShellPanel(",
      "  23   24:     ctx.actions.runCommand(line);",
      "  26     :   return { runs: store.of(ctx.cwd), run };",
      "       27:   return { runs: store.of(ctx.cwd), run, drop };",
      "    ...",
    ].join("\n");

    const read = changeLens.read(input("jj diff", withBreadcrumb));
    const lines = withBreadcrumb.split("\n");

    expect(read?.consumed).toBe(lines.length);
    expect(read?.caption).toBe("1 file · +1 · \u22121");

    const patch = patchText("jj diff", withBreadcrumb);
    expect(patch.split("\n").slice(2)).toEqual([
      "@@ -23,2 +24,2 @@",
      "     ctx.actions.runCommand(line);",
      "-  return { runs: store.of(ctx.cwd), run };",
      "+  return { runs: store.of(ctx.cwd), run, drop };",
    ]);
    expect(patch).not.toContain("export function useShellPanel(");
  });

  test("a file jj will not print says it is binary, and the files after it read", () => {
    const withBinary = [
      "Modified regular file README.md:",
      "    ...    ## image-gallery",
      "  96   96: ",
      "  97   97: ![A photo](docs/screens/pictures.png)",
      "    ...",
      "Removed regular file docs/screens/generative-ui.png:",
      "    (binary)",
      "Modified regular file flake.nix:",
      "    ...",
      " 169    169:         photon = pkgs.fetchurl {",
    ].join("\n");

    const read = changeLens.read(input("jj diff", withBinary));
    expect(read?.consumed).toBe(withBinary.split("\n").length);
    expect(read?.caption).toBe("3 files · 1 binary");

    const binary = read?.blocks[1];
    if (binary?.kind !== "patch") throw new Error("expected a patch");
    expect(binary.patch.split("\n")).toEqual([
      "--- a/docs/screens/generative-ui.png",
      "+++ /dev/null",
      " (binary)",
    ]);
  });

  test("a file jj moved names the file it came from and the file it became", () => {
    const moved = [
      "Modified regular file src/plugins/agenda/test/agendaPane.test.tsx (test/ui/agendaPane.test.tsx => src/plugins/agenda/test/agendaPane.test.tsx):",
      '   1    1: import { test } from "bun:test";',
      "   2    2: ",
    ].join("\n");

    expect(patchText("jj diff", moved).split("\n").slice(0, 2)).toEqual([
      "--- a/test/ui/agendaPane.test.tsx",
      "+++ b/src/plugins/agenda/test/agendaPane.test.tsx",
    ]);
  });

  test("the numbers of a line are two numbers, not two columns of one width", () => {
    const wide = [
      "Modified regular file data/world-countries.json:",
      " 9998  9998:     [28.59, 69.06],",
      " 9999  9999:     [28.45, 68.36],",
      "     10000:     [29.54, 64.95],",
      " 9999 10001:     [30.22, 65.81],",
    ].join("\n");

    const read = changeLens.read(input("jj diff", wide));
    expect(read?.consumed).toBe(wide.split("\n").length);
    expect(read?.caption).toBe("1 file · +1");

    const patch = patchText("jj diff", wide);
    expect(patch.split("\n").slice(2)).toEqual([
      "@@ -9998,3 +9998,4 @@",
      "     [28.59, 69.06],",
      "     [28.45, 68.36],",
      "+    [29.54, 64.95],",
      "     [30.22, 65.81],",
    ]);
  });

  test("a jj diff that printed a git patch is the patch lens's, not this one", () => {
    const git = [
      "diff --git a/src/a.ts b/src/a.ts",
      "index 1234567..89abcde 100644",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -1,2 +1,2 @@",
      "-const a = 1;",
      "+const a = 2;",
    ].join("\n");

    expect(changeLens.match(input("jj diff --git", git))).toBe(0);
    expect(patchLens.match(input("jj diff --git", git))).toBeGreaterThan(0.9);
  });

  test("a change this form does not explain ends the reading, and its lines print", () => {
    const answer = [
      "Changed modification type src/a.sh:",
      "  old mode 100644",
      "  new mode 100755",
    ].join("\n");

    expect(changeLens.match(input("jj diff", answer))).toBe(0);
  });

  test("an answer this form never opened is not read at all", () => {
    expect(
      changeLens.match(
        input(
          "jj log",
          "@  abc123def knoopx@gmail.com today 10:00:07 12345678\n│  (no description set)",
        ),
      ),
    ).toBe(0);
  });
});
