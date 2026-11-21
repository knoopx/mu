import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../core/lib/lenses/command";
import { commitsLens } from "./commits";
import type { LensInput } from "../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const ONELINE = [
  "3c84698a feat: add board pane views and a calendar plugin",
  "4faea922 fix(core): hand a jump back's pictures back to the composer",
  "11a70928 docs(readme): the plan pane",
].join("\n");

describe("a commit list", () => {
  test("a process listing is not a commit log", () => {
    const procs = [
      "2761129 /run/current-system/sw/bin/bash -c cd /home/knoopx/Projects/gpuix-apps/mu && rg -n 'views'",
      "2761130 /run/current-system/sw/bin/bash -c cd /home/knoopx/Projects/gpuix-apps/mu && rg -n 'slots.views'",
    ].join("\n");

    expect(commitsLens.match(input("pgrep -af smoke.log", procs))).toBe(0);
    expect(commitsLens.read(input("pgrep -af smoke.log", procs))).toBeNull();
  });

  test("a change with no description says so, in quiet ink", () => {
    const read = commitsLens.read(
      input(
        "git log --oneline",
        ["e832f45e ", "4faea922 feat: add board pane views"].join("\n"),
      ),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.primary).toBe("(no description)");
    expect(block.rows[0]?.primaryMuted).toBe(true);
    expect(block.rows[1]?.primaryMuted).toBeUndefined();
  });

  test("the hash rides the log's id column and the subject is the line", () => {
    const read = commitsLens.read(input("git log --oneline -3", ONELINE));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(3);
    expect(block.rows[0]?.id).toBe("3c84698a");
    expect(block.rows[0]?.primary).toBe(
      "feat: add board pane views and a calendar plugin",
    );
    expect(read?.caption).toBe("3 commits");
  });

  test("a long-form log is not read: its text is the answer", () => {
    const long = "commit 3c84698a\nAuthor: knoopx\nDate: today";
    expect(commitsLens.match(input("git log -1", long))).toBe(0);
  });

  test("a list of hashes is believed more where a log command ran", () => {
    expect(
      commitsLens.match(input("git log --oneline", ONELINE)),
    ).toBeGreaterThan(0.85);
    expect(commitsLens.match(input("cat hashes.txt", ONELINE))).toBeLessThan(
      0.85,
    );
  });

  test("a graph log is read into change rows, not printed", () => {
    const graph = [
      "@  4fa9c1de knoopx@gmail.com 2026-11-15 07:38:12 7f3c2a91",
      "│  fix(lenses): keep the harness note off the lines a lens reads",
      "○  3b71f0aa knoopx@gmail.com 2026-11-15 07:11:44 a2c9d104",
      "│  feat(lenses): read a command's answer into rows",
    ].join("\n");

    expect(
      commitsLens.match(input("jj log -r 'ancestors(@, 4)'", graph)),
    ).toBeGreaterThan(0.9);

    const read = commitsLens.read(input("jj log -r 'ancestors(@, 4)'", graph));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(2);
    expect(block.rows[0]?.id).toBe("4fa9c1de");
    expect(block.rows[0]?.primary).toBe(
      "fix(lenses): keep the harness note off the lines a lens reads",
    );
    expect(block.rows[0]?.secondary).toBe(
      "knoopx@gmail.com · 2026-11-15 07:38:12",
    );
    expect(block.rows[0]?.trailing).toBe("7f3c2a91");
    expect(block.rows[1]?.id).toBe("3b71f0aa");
    expect(read?.caption).toBe("2 changes");
    expect(read?.consumed).toBe(4);
  });

  test("a change with no line under it says so, in quiet ink", () => {
    const graph = [
      "@  4fa9c1de knoopx@gmail.com 2026-11-15 07:38:12 7f3c2a91",
      "○  3b71f0aa knoopx@gmail.com 2026-11-15 07:11:44 a2c9d104",
    ].join("\n");

    const read = commitsLens.read(input("jj log", graph));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.primary).toBe("(no description)");
    expect(block.rows[0]?.primaryMuted).toBe(true);
  });
});
