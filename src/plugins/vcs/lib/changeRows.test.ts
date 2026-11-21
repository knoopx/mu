import { describe, expect, test } from "bun:test";
import type { Change, GraphNode } from "adwaita-gpuix";
import { bookmarkFigures, changeRowSpecs } from "./changeRows";

const ACCENT = "#accent";
const MARK = "#gold";

const change = (
  change_id: string,
  description: string,
  over: Partial<Change> = {},
): Change => ({
  change_id,
  commit_id: `c-${change_id}`,
  description,
  author: "knoopx",
  timestamp: "2026-11-12 18:22:05 +01:00",
  immutable: false,
  empty: false,
  has_conflicts: false,
  parents: [],
  ...over,
});

const node = (id: string, offset: number): GraphNode => ({
  id,
  offset,
  branch: 0,
  routes: [],
});

const ROWS: Change[] = [
  change("lwkqvtz4pwus", "docs(readme): what the changes scenes show"),
  change("xuxtywxwsupv", "fix(env): keep mu's loader paths"),
  change("suywnypuzmsz", "chore(deps): bump the adwaita-gpuix source pin"),
];

const GRAPH = ROWS.map((entry) => node(entry.commit_id, 0));

const BOOKMARKS = new Map<string, string[]>([
  ["lwkqvtz4pwus", ["main"]],
  ["suywnypuzmsz", ["release", "origin/release"]],
]);

const specs = (over = {}) =>
  changeRowSpecs(ROWS, {
    graph: GRAPH,
    bookmarks: BOOKMARKS,
    currentId: "lwkqvtz4pwus",
    sel: 0,
    accent: ACCENT,
    markInk: MARK,
    ...over,
  });

describe("a change row", () => {
  test("one row per change, in the order the stack lists them", () => {
    const rows = specs();
    expect(rows.map((row) => row.change.change_id)).toEqual(
      ROWS.map((entry) => entry.change_id),
    );
    expect(rows.map((row) => row.index)).toEqual([0, 1, 2]);
  });

  test("the lane diagram is read by index, so the dot is its own row's", () => {
    const rows = specs();
    for (const row of rows) {
      expect(row.node?.id).toBe(`c-${row.change.change_id}`);
    }

    expect(rows[0]?.prev).toBeNull();
    expect(rows[1]?.prev?.id).toBe("c-lwkqvtz4pwus");
  });

  test("the name is the description's first line, and its age a relative word", () => {
    const rows = specs();
    expect(rows[1]?.label).toBe("fix(env): keep mu's loader paths");
    for (const row of rows) expect(row.age).toMatch(/^(now|\d+[smhdw])$/);
  });

  test("a change nothing points at carries no mark", () => {
    const rows = specs();
    expect(rows[1]?.figures).toEqual([]);
  });

  test("a bookmark rides as one marked figure, the crowd counted", () => {
    const rows = specs();
    expect(rows[0]?.figures).toEqual([
      {
        icon: "bookmark",
        text: "main",
        ink: "row",
        chip: true,
        glyphColor: MARK,
      },
    ]);
    expect(rows[2]?.figures).toEqual([
      {
        icon: "bookmark",
        text: "release origin/release",
        ink: "row",
        chip: true,
        glyphColor: MARK,
      },
    ]);
  });

  test("a bookmark asks for the row's own ink, not the quiet figure ink", () => {
    const figure = bookmarkFigures(["main"], MARK)[0];
    expect(figure?.ink).toBe("row");
    expect(figure?.chip).toBe(true);
    expect(figure?.glyphColor).toBe(MARK);
  });

  test("a bookmark crowd is counted rather than run off the row", () => {
    expect(bookmarkFigures(["a", "b", "c", "d", "e"], MARK)[0]?.text).toBe(
      "a b c +2",
    );
  });

  test("the working copy is the picked row, and only its dot takes the accent", () => {
    const rows = specs({ currentId: "xuxtywxwsupv" });
    expect(rows.map((row) => row.picked)).toEqual([false, true, false]);
    expect(rows[1]?.dotStroke).toBe(ACCENT);
    expect(rows[0]?.dotStroke ?? null).toBeNull();
  });

  test("the cursor's row is the one row whose name travels", () => {
    expect(specs({ sel: 1 }).map((row) => row.labelScrolls)).toEqual([
      false,
      true,
      false,
    ]);

    expect(specs({ sel: ROWS.length }).every((row) => !row.labelScrolls)).toBe(
      true,
    );
  });

  test("a quiet row under the cursor still shows its name's end", () => {
    const rows = changeRowSpecs(
      [
        change("ddd", "", { immutable: true }),
        change(
          "eee",
          "refactor(lenses): a plate of text states no line counts",
          {
            immutable: true,
          },
        ),
      ],
      {
        graph: [],
        bookmarks: new Map(),
        currentId: null,
        sel: 1,
        accent: ACCENT,
        markInk: MARK,
      },
    );
    expect(rows.map((row) => row.dimmed)).toEqual([true, true]);
    expect(rows.map((row) => row.labelScrolls)).toEqual([false, true]);
  });

  test("a change with nothing to read, or nothing to do, is quiet", () => {
    const rows = changeRowSpecs(
      [
        change("aaa", ""),
        change("bbb", "feat(x): a real change", { immutable: true }),
        change("ccc", "fix(y): a live change"),
      ],
      {
        graph: [],
        bookmarks: new Map(),
        currentId: null,
        sel: 0,
        accent: ACCENT,
        markInk: MARK,
      },
    );
    expect(rows.map((row) => row.dimmed)).toEqual([true, true, false]);

    expect(rows[0]?.label).not.toBe("");

    expect(rows.some((row) => row.picked)).toBe(false);
  });
});
