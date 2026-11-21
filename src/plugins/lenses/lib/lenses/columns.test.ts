import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../../core/lib/lenses/command";
import { columnsLens } from "./columns";
import type { LensInput } from "../../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const PS = [
  "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND",
  "root           1  0.0  0.0  21400 11088 ?        Ss   nov09   1:10 /run/current-system/systemd",
  "root           2  0.0  0.0      0     0 ?        S    nov09   0:00 [kthreadd]",
  "root           3  0.0  0.0      0     0 ?        S    nov09   0:00 [pool_workqueue_release]",
].join("\n");

const DF = [
  "Filesystem      Size  Used Avail Use% Mounted on",
  "/dev/nvme1n1p2  2,8T  2,5T  285G  90% /",
  "tmpfs            16G  8,7M   16G   1% /run",
  "devtmpfs        3,1G     0  3,1G   0% /dev",
].join("\n");

const CSV = [
  "id,title,priority",
  "1,ship the lens,high",
  "2,write its tests,medium",
].join("\n");

describe("a table with a header", () => {
  test("a fixed-width table is cut by where its header's words begin", () => {
    const read = columnsLens.read(input("ps aux", PS));
    const block = read?.blocks[0];
    if (block?.kind !== "grid") throw new Error("expected a grid");

    expect(block.head).toEqual([
      "USER",
      "PID",
      "%CPU",
      "%MEM",
      "VSZ",
      "RSS",
      "TTY",
      "STAT",
      "START",
      "TIME",
      "COMMAND",
    ]);

    expect(block.rows[0]?.[1]).toBe("1");
    expect(block.rows[0]?.[10]).toBe("/run/current-system/systemd");
    expect(block.rows[2]?.[10]).toBe("[pool_workqueue_release]");
    expect(read?.consumed).toBe(4);
    expect(read?.caption).toBe("3 rows · 11 columns");
  });

  test("a column printed right-aligned keeps its figures whole", () => {
    // The values do not begin under the header word that names their column:
    // a column of figures is padded on its left, so its values begin wherever
    // their length puts them. Cutting at the header would split one value in two.
    const shifted = [
      "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND",
      "dana   1184489 21.5  2.5 14328856 1696852 ?      Sl   21:53  27:08 /nix/store/firefox",
      "dana    396463  0.0  0.0 220652  3172 pts/4    S+   nov12   0:00 bash",
      "root           1  0.0  0.0  21400 11088 ?        Ss   nov09   1:10 /run/systemd",
    ].join("\n");

    const read = columnsLens.read(input("ps aux", shifted));
    const block = read?.blocks[0];
    if (block?.kind !== "grid") throw new Error("expected a grid");

    expect(block.rows[0]).toEqual([
      "dana",
      "1184489",
      "21.5",
      "2.5",
      "14328856",
      "1696852",
      "?",
      "Sl",
      "21:53",
      "27:08",
      "/nix/store/firefox",
    ]);
    expect(block.rows[2]?.[1]).toBe("1");
  });

  test("a header that names one word per column is read as a table, whole", () => {
    const CHANGES = [
      "commit        change        message                                                           status",
      "aa85e8fdc7e7  vkoxwqlrnpvw  feat(music): draw sleeves on release-group cards and track rows   ok",
      "c37742472b1f  9wqtrkpnvzx   feat(markets): show the last prices read on a Markets pane board  ok",
      "fac17747de03  kp4zvnrm0qw   feat(codemode): draw the picture a script showed in its log row   ok",
    ].join("\n");

    // A message column carries spaces, so its cells are cut by the header, and
    // a verdict in the last column is one column among four.
    expect(
      columnsLens.match(input("mu-changes", CHANGES)),
    ).toBeGreaterThanOrEqual(0.9);

    const read = columnsLens.read(input("mu-changes", CHANGES));
    const block = read?.blocks[0];
    if (block?.kind !== "grid") throw new Error("expected a grid");

    expect(block.head).toEqual(["commit", "change", "message", "status"]);
    expect(block.rows[0]).toEqual([
      "aa85e8fdc7e7",
      "vkoxwqlrnpvw",
      "feat(music): draw sleeves on release-group cards and track rows",
      "ok",
    ]);
    expect(read?.caption).toBe("3 rows · 4 columns");
  });

  test("a comma-separated table reads the same way", () => {
    const read = columnsLens.read(input("cat tasks.csv", CSV));
    const block = read?.blocks[0];
    if (block?.kind !== "grid") throw new Error("expected a grid");

    expect(block.head).toEqual(["id", "title", "priority"]);
    expect(block.rows.map((row) => [...row])).toEqual([
      ["1", "ship the lens", "high"],
      ["2", "write its tests", "medium"],
    ]);
    expect(read?.caption).toBe("2 rows · 3 columns");
  });

  test("a table that fills its budget says nothing about the rows that did not stand", () => {
    const rows = Array.from({ length: 40 }, (_, i) => `r${String(i)},a,b`).join(
      "\n",
    );
    const read = columnsLens.read(input("cat big.csv", `id,a,b\n${rows}`));
    const block = read?.blocks[0];
    if (block?.kind !== "grid") throw new Error("expected a grid");

    expect(block.rows).toHaveLength(30);
    expect(block.hidden).toBe(10);

    expect(read?.caption).toBe("40 rows · 3 columns");
    expect(read?.consumed).toBe(41);
  });

  test("a table is sure when the command was asked for one, and likely when it only lines up", () => {
    const named = columnsLens.match(input("df -h", DF));
    const plain = columnsLens.match(input("cat out.txt", DF));
    const ps = columnsLens.match(input("ps aux", PS));

    expect(ps).toBeGreaterThan(0.85);
    expect(named).toBe(plain + 0.2);
    expect(plain).toBeGreaterThan(0.55);
  });

  test("a ragged table is not a table", () => {
    const ragged = ["a,b,c", "1,2", "3,4", "5,6,7,8"].join("\n");
    expect(columnsLens.match(input("cat ragged.csv", ragged))).toBe(0);
  });

  test("prose is not a table, however many lines it has", () => {
    expect(
      columnsLens.match(
        input("cat notes.md", "Notes\n=====\n\nRemember the milk"),
      ),
    ).toBe(0);
  });

  const JJ_STATE = [
    "The working copy has no changes.",
    "Working copy  (@) : ktkutswt d24d3099 (empty) (no description set)",
    "Parent commit (@-): mzxurnmy 6aea2742 (no description set)",
    "@  ktkutswt knoopx@gmail.com 2026-11-15 19:32:09 d24d3099",
    "\u2502  (empty) (no description set)",
    "\u25cb  mzxurnmy knoopx@gmail.com 2026-11-15 19:32:09 6aea2742",
  ].join("\n");

  test("a sentence wearing the first line is not a header, however the answer is padded", () => {
    expect(
      columnsLens.match(input("jj st && jj log -r 'ancestors(@,5)'", JJ_STATE)),
    ).toBe(0);
    expect(columnsLens.read(input("jj st", JJ_STATE))).toBeNull();
  });

  test("a markdown heading is not a two-column table", () => {
    const todo = [
      "# TODO",
      "",
      "- [ ] dsh: cordis-like plugin architecture — the half that is done",
      "- [x] snapcompact — shipped as src/plugins/snapcompact/",
      "- [ ] subagents",
    ].join("\n");

    expect(columnsLens.match(input("cat TODO.md | head -60", todo))).toBe(0);
  });

  test("an aligned run of two columns is text, not a table", () => {
    const context = [
      "src/plugins/mercadona/lib/answer.ts-114-  return blocks(",
      'src/plugins/mercadona/lib/answer.ts-115-    counted(groups.length, "clone group", "clone groups"),',
      'src/plugins/mercadona/lib/answer.ts-116-    counted(tokens, "token"),',
      "src/plugins/mercadona/lib/answer.ts-117-  );",
    ].join("\n");

    expect(
      columnsLens.match(
        input("grep -n 'return blocks(' -A 3 src/a.ts", context),
      ),
    ).toBe(0);
  });

  test("a list of changed paths is not a table of status and path", () => {
    const names = [
      "M docs/screens/changes.png",
      "M docs/screens/code-quality.png",
      "M docs/screens/figures.png",
      "M docs/screens/github.png",
    ].join("\n");

    expect(columnsLens.match(input("jj status", names))).toBe(0);
  });
});
