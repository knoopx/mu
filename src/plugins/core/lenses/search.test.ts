import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../lib/lenses/command";
import { searchLens } from "./search";
import type { LensInput } from "../lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const HITS = [
  "engineering/agents/data-engineer/tools/render-jsx.nu:170:            | to json",
  "personal/agents/activity-planner/tools/salavol-events.nu:51:        } | to json",
  "personal/agents/activity-planner/tools/songkick-events.nu:55:        } | to json",
  "personal/agents/shopping-assistant/tools/mercadona-search.nu:21:        let body = {query: $query} | to json",
].join("\n");

describe("search hits", () => {
  test("a grep of a whole tree is read as hits, one row per hit", () => {
    const read = searchLens.read(input("grep -rn 'to json' skills/", HITS));

    expect(read).not.toBeNull();
    expect(read?.consumed).toBe(4);
    const block = read?.blocks[0];
    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(4);

    expect(block.rows[0]?.primary).toBe("| to json");
    expect(block.rows[0]?.secondary).toBe(
      "engineering/agents/data-engineer/tools/render-jsx.nu:170",
    );
    expect(block.rows[1]?.secondary).toBe(
      "personal/agents/activity-planner/tools/salavol-events.nu:51",
    );
    expect(block.rows.every((row) => row.id === undefined)).toBe(true);
  });

  test("the caption says how many hits and how many files, which the rows do not", () => {
    const read = searchLens.read(input("rg -n 'to json'", HITS));
    expect(read?.caption).toBe("4 hits · 4 files");
  });

  test("a command that searched by name is sure; a wall of text that looks like hits is only likely", () => {
    expect(searchLens.match(input("rg -n 'x' src/", HITS))).toBeGreaterThan(
      0.9,
    );
    expect(searchLens.match(input("cat notes.txt", HITS))).toBeLessThan(
      searchLens.match(input("grep -rn 'x' .", HITS)),
    );
  });

  test("prose is not hits, and a reading stops at the first line without a place", () => {
    expect(
      searchLens.match(input("ls", "the quick brown fox\njumps over")),
    ).toBe(0);

    const read = searchLens.read(input("rg -n x", `${HITS}\n---\nsome footer`));
    expect(read?.consumed).toBe(4);
  });

  test("the rule after the last group belongs to a reading that ended there", () => {
    const read = searchLens.read(
      input(
        "grep -rn 'caption:' src -A 1",
        [
          "src/a.ts:10:  caption: partsLine(",
          'src/a.ts-11-    counted(rows.length, "hit"),',
          "--",
          "grep: src/b.ts: No such file or directory",
        ].join("\n"),
      ),
    );
    expect(read?.consumed).toBe(3);
  });

  test("a long result paints its budget and says how much did not stand", () => {
    const many = Array.from(
      { length: 40 },
      (_, i) => `src/a.ts:${String(i + 1)}:hit`,
    ).join("\n");
    const read = searchLens.read(input("rg -n hit", many));
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(24);
    expect(block.hidden).toBe(16);

    expect(read?.consumed).toBe(40);

    expect(read?.caption).toBe("40 hits · 1 file");
    expect(read?.caption ?? "").not.toInclude("not shown");
  });

  const ONE_FILE = [
    '84:        name="article"',
    "85-        size={STATE_GLYPH}",
    "86-        color={t.color.text.primary}",
    "87-        style={{ flexShrink: 0 }}",
  ].join("\n");

  test("a grep of one file names no path on its hits, so the file comes from the command", () => {
    const read = searchLens.read(
      input(
        "grep -n article -A 3 src/plugins/lenses/components/TestRunRows.tsx",
        ONE_FILE,
      ),
    );
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(1);
    expect(block.rows[0]?.primary).toBe('name="article"');
    expect(block.rows[0]?.secondary).toBe(
      "src/plugins/lenses/components/TestRunRows.tsx:84",
    );
  });

  test("a hit carries the file it was found in, so the row can open it", () => {
    const read = searchLens.read(input("grep -rn 'to json' skills/", HITS));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.file).toEqual({
      path: "engineering/agents/data-engineer/tools/render-jsx.nu",
      line: 170,
    });

    const one = searchLens.read(
      input(
        "grep -n article -A 3 src/plugins/lenses/components/TestRunRows.tsx",
        ONE_FILE,
      ),
    );
    const oneBlock = one?.blocks[0];
    if (oneBlock?.kind !== "rows") throw new Error("expected rows");
    expect(oneBlock.rows[0]?.file).toEqual({
      path: "src/plugins/lenses/components/TestRunRows.tsx",
      line: 84,
    });

    const two = searchLens.read(input("grep -n x a.ts b.ts", "3:hit"));
    const twoBlock = two?.blocks[0];
    if (twoBlock?.kind !== "rows") throw new Error("expected rows");
    expect(twoBlock.rows[0]?.file).toEqual({ path: "", line: 3 });
  });

  test("the neighbours a -A printed under a match are that match's own lines", () => {
    const read = searchLens.read(
      input("grep -n article -A 3 src/a.ts", ONE_FILE),
    );
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;

    expect(block.rows[0]?.members).toEqual([
      "        size={STATE_GLYPH}",
      "        color={t.color.text.primary}",
      "        style={{ flexShrink: 0 }}",
    ]);
    expect(read?.consumed).toBe(4);
    expect(read?.caption).toBe("1 hit · 1 file · 3 context lines");
  });

  test("a hit hands the log the whole run the program printed, in the file's own order", () => {
    const read = searchLens.read(
      input("grep -n article -A 3 src/a.ts", ONE_FILE),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.source).toEqual({
      lines: [
        '        name="article"',
        "        size={STATE_GLYPH}",
        "        color={t.color.text.primary}",
        "        style={{ flexShrink: 0 }}",
      ],

      at: 0,
    });
  });

  test("a neighbour that holds nothing is a blank line of the file, not a line to show", () => {
    const read = searchLens.read(
      input(
        "grep -n ROW_DETAIL -A 3 src/a.ts",
        [
          '57:export const ROW_DETAIL = "micro" satisfies TextRole;',
          "58-",
          "59-/* Columns of monospace text */",
        ].join("\n"),
      ),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.members).toEqual(["/* Columns of monospace text */"]);
    expect(block.rows[0]?.source?.lines).toEqual([
      'export const ROW_DETAIL = "micro" satisfies TextRole;',
      "/* Columns of monospace text */",
    ]);
    expect(read?.consumed).toBe(3);
    expect(read?.caption).toBe("1 hit · 1 file · 1 context line");
  });

  test("a match on a blank line ends the run rather than buying a blank row", () => {
    const read = searchLens.read(
      input(
        "rg -n 'x' src/a.ts",
        [
          "src/a.ts:1:export const a = 1;",
          "src/a.ts:2:export const b = 2;",
          "src/a.ts:3:",
          "src/a.ts:9:export const c = 3;",
        ].join("\n"),
      ),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows.map((row) => row.secondary)).toEqual([
      "src/a.ts:1",
      "src/a.ts:2",
    ]);
    expect(block.rows.every((row) => row.primary !== "")).toBe(true);
    expect(read?.consumed).toBe(2);
    expect(read?.caption).toBe("2 hits \u00b7 1 file");
  });

  test("a group cut by head still reads when the match is in it", () => {
    const before = [
      "46-            painted red everywhere a run went red is a wall of red",
      "47-            mark above it does not already say. */}",
      "48-        <T",
      '49:          size="caption"',
      "50-          color={t.color.text.primary}",
    ].join("\n");
    const read = searchLens.read(
      input("grep -n size -B 3 -A 3 src/a.ts", before),
    );
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(1);
    expect(block.rows[0]?.secondary).toBe("src/a.ts:49");

    expect(block.rows[0]?.members?.[0]).toBe(
      "            painted red everywhere a run went red is a wall of red",
    );
    expect(block.rows[0]?.source?.at).toBe(3);
    expect(block.rows[0]?.source?.lines[3]).toBe('          size="caption"');
    expect(read?.consumed).toBe(5);
  });

  test("neighbours with no match to own them are not read", () => {
    const orphan = ["46-  one line", "47-  another line"].join("\n");

    expect(searchLens.match(input("grep -n x -B 2 src/a.ts", orphan))).toBe(0);
    expect(
      searchLens.read(input("grep -n x -B 2 src/a.ts", orphan)),
    ).toBeNull();
  });

  test("a bare line number is only a hit when a search printed it", () => {
    const numbered = [
      "1: the quick brown fox",
      "2: jumps over the lazy dog",
    ].join("\n");

    expect(searchLens.match(input("cat -n notes.txt", numbered))).toBe(0);
    expect(
      searchLens.match(input("grep -n fox notes.txt", numbered)),
    ).toBeGreaterThan(0.9);
  });

  const STAMPED = [
    "src/plugins/core/lib/ui/toolRowPaint.ts-437-/** A tool's own body column. */",
    "src/plugins/core/lib/ui/toolRowPaint.ts:438:export const toolBodyStack = (t: AdwaitaTheme): StyleDesc => ({",
    "src/plugins/core/lib/ui/toolRowPaint.ts-439-  ...toolGapColumn(t),",
    "src/plugins/core/lib/ui/toolRowPaint.ts-440-  flexShrink: 0,",
    "--",
    "src/plugins/core/lib/ui/toolRows.ts-145-/** The body of a data row. */",
    "src/plugins/core/lib/ui/toolRows.ts:146:export const toolBodyColumn: StyleDesc = {",
    'src/plugins/core/lib/ui/toolRows.ts-147-  display: "flex",',
  ].join("\n");

  test("a search that stamped its neighbours with the path is read, not printed", () => {
    const command = "rg -n -B8 -A25 'export const toolBody' src";
    expect(searchLens.match(input(command, STAMPED))).toBeGreaterThan(0.9);

    const read = searchLens.read(input(command, STAMPED));
    const block = read?.blocks[0];
    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(2);
    expect(block.rows[0]?.secondary).toBe(
      "src/plugins/core/lib/ui/toolRowPaint.ts:438",
    );
    expect(block.rows[1]?.secondary).toBe(
      "src/plugins/core/lib/ui/toolRows.ts:146",
    );

    expect(block.rows[0]?.members).toEqual([
      "/** A tool's own body column. */",
      "  ...toolGapColumn(t),",
      "  flexShrink: 0,",
    ]);
    expect(block.rows[1]?.members).toEqual([
      "/** The body of a data row. */",
      '  display: "flex",',
    ]);

    expect(read?.consumed).toBe(8);
    expect(read?.caption).toBe("2 hits · 2 files · 5 context lines");
  });

  test("a neighbour stamped with another file waits for the match it came from", () => {
    const read = searchLens.read(
      input("rg -n one src", "a.ts:1:one\nb.ts-2-two\nb.ts:3:three"),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.members).toBeUndefined();
    expect(block.rows[1]?.members).toEqual(["two"]);
    expect(block.rows[1]?.source).toEqual({ lines: ["two", "three"], at: 1 });
  });

  test("a neighbour whose own text has colons in it is still a neighbour", () => {
    const read = searchLens.read(
      input(
        "rg -n clock src",
        'src/a.ts-10-  const at = "12:34:56";\nsrc/a.ts:11:const clock = at;',
      ),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(1);
    expect(block.rows[0]?.secondary).toBe("src/a.ts:11");
    expect(block.rows[0]?.members).toEqual(['  const at = "12:34:56";']);
  });

  test("a context wider than the row is cut, and the cut is stated", () => {
    const before = Array.from({ length: 8 }, (_, i) => `  b${String(i)}`);
    const after = Array.from({ length: 25 }, (_, i) => `  a${String(i)}`);
    const answer = [
      ...before.map((text, i) => `src/a.ts-${String(30 + i)}-${text}`),
      "src/a.ts:38:x",
      ...after.map((text, i) => `src/a.ts-${String(39 + i)}-${text}`),
    ].join("\n");
    const read = searchLens.read(input("rg -n -B8 -A25 x src", answer));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.members).toHaveLength(12);
    expect(block.rows[0]?.source).toEqual({
      lines: [...before.slice(-6), "x", ...after.slice(0, 6)],
      at: 6,
    });
    expect(read?.consumed).toBe(34);

    expect(read?.caption).toBe("1 hit · 1 file · 33 context lines");
    expect(read?.caption ?? "").not.toInclude("not shown");
  });

  test("a search never counts its own hits above the plate of hits", () => {
    const read = searchLens.read(input("rg -n 'to json'", HITS));

    expect(searchLens.statesAbove).toBe(false);
    expect(read?.caption ?? "").not.toInclude("not shown");
  });

  test("a hit printed on its own stands in the row's column, not the file's", () => {
    const read = searchLens.read(
      input("rg plan src", "src/plan.ts:3:  const plan = load(state);"),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.source).toEqual({
      lines: ["const plan = load(state);"],
      at: 0,
    });
  });

  test("a search pointed at two files leaves no file to borrow, and the rule between groups is read", () => {
    const read = searchLens.read(
      input(
        "grep -n members src/a.tsx src/b.tsx",
        "a.tsx:7:  members,\n--\n8-  plain\n9:  members: readonly string[];",
      ),
    );
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(2);
    expect(block.rows[0]?.secondary).toBe("a.tsx:7");
    // No file to borrow: the row prints the number where the address would be.
    expect(block.rows[1]?.secondary).toBe("9");
    expect(block.rows[1]?.members).toEqual(["  plain"]);

    expect(read?.consumed).toBe(4);
  });
});
