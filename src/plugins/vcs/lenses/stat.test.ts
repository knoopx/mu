import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../core/lib/lenses/command";
import { statLens } from "./stat";
import type { ChangedFile, LensInput } from "../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const JJ = [
  "docs/screens/plugins.png                     | (binary) -10 bytes",
  "src/plugins/vcs/hooks/useChangesActions.ts   | 66 ++++++++----------------------",
  "src/plugins/vcs/hooks/useChangesSelection.ts | 31 +++-----------",
  "src/plugins/vcs/lib/keymap.ts                |  1 -",
  "src/plugins/vcs/lib/shortcuts.ts             |  1 -",
  "5 files changed, 23 insertions(+), 76 deletions(-)",
].join("\n");

const GIT = [
  "M agent/extensions/ask-user/telegram/client.ts      | 12 +----",
  "M agent/extensions/ask-user/telegram/config.ts      | 14 +------",
  "4 files changed, 10 insertions(+), 46 deletions(-)",
].join("\n");

const NUMSTAT = [
  "23\t43\tsrc/plugins/vcs/hooks/useChangesActions.ts",
  "0\t1\ttest/ui/vcsRows.test.tsx",
].join("\n");

const filesOf = (command: string, text: string) => {
  const read = statLens.read(input(command, text));
  const block = read?.blocks[0];
  if (block?.kind !== "changes") throw new Error("expected change rows");
  return { read, block };
};

const at = (files: readonly ChangedFile[], index: number): ChangedFile => {
  const file = files[index];
  if (file === undefined) throw new Error(`no file at ${String(index)}`);
  return file;
};

describe("a diff's stat", () => {
  test("the summary line's figures ride the header", () => {
    const { read, block } = filesOf("jj diff --stat", JJ);

    expect(read?.caption).toBe("5 files · 1 binary · +23 · \u221276");
    expect(block.files).toHaveLength(5);
    expect(at(block.files, 1).path).toBe(
      "src/plugins/vcs/hooks/useChangesActions.ts",
    );

    expect(read?.consumed).toBe(6);
  });

  test("a stat's total is one figure, and its bar is a picture, not two counts", () => {
    const { block } = filesOf("jj diff --stat", JJ);

    expect(at(block.files, 1).stat).toEqual({
      changed: 66,
      additions: 8,
      deletions: 22,
    });
    expect(at(block.files, 2).stat).toEqual({
      changed: 31,
      additions: 3,
      deletions: 11,
    });

    expect(at(block.files, 1).insertions).toBe(0);
    expect(at(block.files, 1).deletions).toBe(0);
  });

  test("a binary file has no count to add up and states no figure", () => {
    const { block } = filesOf("jj diff --stat", JJ);

    expect(at(block.files, 0).path).toBe("docs/screens/plugins.png");
    expect(at(block.files, 0).stat).toBeUndefined();

    expect(at(block.files, 0).insertions).toBe(0);
    expect(at(block.files, 0).deletions).toBe(0);
  });

  test("git's status letter rides the row, because git wrote it", () => {
    const { read, block } = filesOf("git diff --stat --name-status", GIT);

    expect(at(block.files, 0).status).toBe("M");
    expect(at(block.files, 0).stat?.changed).toBe(12);
    expect(read?.caption).toBe("4 files · +10 · \u221246");
  });

  test("a stat that lost its summary to a pipe says only the files it read", () => {
    const cut = ["src/a.ts | 4 ++--", "src/b.ts | 2 +-"].join("\n");

    expect(
      statLens.read(input("git diff --stat | head -20", cut))?.caption,
    ).toBe("2 files");
  });

  test("an answer that states both counts per file wears the app's own change rows", () => {
    const { read, block } = filesOf("git diff --numstat", NUMSTAT);

    expect(block.files).toHaveLength(2);
    expect(block.files[0]).toEqual({
      path: "src/plugins/vcs/hooks/useChangesActions.ts",
      status: "",
      insertions: 23,
      deletions: 43,
    });

    expect(read?.caption).toBe("2 files · +23 · \u221244");
  });

  test("the budget says which files did not stand", () => {
    const many = Array.from(
      { length: 30 },
      (_, index) => `src/file${String(index)}.ts | ${String(index + 1)} +`,
    ).join("\n");
    const { read, block } = filesOf("git diff --stat", many);

    expect(block.files).toHaveLength(24);
    expect(block.hidden).toBe(6);

    expect(read?.caption ?? "").not.toInclude("not shown");
  });

  test("a table with a number in it is not a stat", () => {
    expect(
      statLens.match(
        input(
          "bun run report",
          [
            "| file | changed |",
            "| src/a.ts | 2 items |",
            "| src/b.ts | 4 items |",
          ].join("\n"),
        ),
      ),
    ).toBe(0);

    expect(statLens.match(input("ls", "a.txt | 3\nb.txt | 5"))).toBe(0);
  });

  test("a run of files with their counts is read from where it starts", () => {
    const prettier = [
      "src/plugins/vcs/components/VcsGraphRows.tsx 41ms (unchanged)",
      "src/plugins/vcs/lib/graphRows.ts 7ms (unchanged)",
      "src/plugins/vcs/components/VcsGraphRows.tsx | 27 +++++++++++-------",
      "src/plugins/vcs/lib/graphRows.ts            | 11 +++----",
      "5 files changed, 85 insertions(+), 45 deletions(-)",
    ].join("\n");

    const lines = prettier.split("\n");
    const from = 2;
    const offered: LensInput = {
      command: "bunx prettier --write src",
      shape: lexicalShapeOf("bunx prettier --write src"),
      label: "",
      lines: lines.slice(from),
    };
    expect(statLens.match(offered)).toBeGreaterThan(0.7);
    const read = statLens.read(offered);
    expect(read?.consumed).toBe(lines.length - from);
    expect(read?.caption).toBe("5 files · +85 · \u221245");
  });
});
