import { describe, expect, test } from "bun:test";

import { NEIGHBOURS_SHOWN } from "../constants";
import type { SkillNeighbour, SkillRow } from "../types";
import { graphLinesOf, skillPanelRows } from "./panelRows";

const kept = (name: string, over: Partial<SkillRow> = {}): SkillRow => ({
  name,
  description: "how this repo is run",
  body: "step one\nstep two",
  origin: "written",
  plugin: "",
  reason: "it took an hour to work out",
  sessionId: "sess-1",
  related: [],
  version: 3,
  createdAt: 1,

  updatedAt: Date.now(),
  accessedAt: 3,
  accessCount: 4,
  ...over,
});

const shipped = (over: Partial<SkillRow> = {}): SkillRow => ({
  name: "jujutsu",
  description: "how this repository's change log is driven",
  body: "use jj",
  origin: "build",
  plugin: "vcs",
  reason: "",
  sessionId: "",
  related: [],
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  ...over,
});

const figuresOf = (row: unknown): string[] =>
  ((row as { figures?: { text: string }[] }).figures ?? []).map(
    (figure) => figure.text,
  );

const markedOf = (row: unknown): string[] =>
  ((row as { figures?: { icon?: string; text: string }[] }).figures ?? []).map(
    (figure) =>
      figure.icon === undefined && figure.text === ""
        ? "—"
        : `${figure.icon ?? ""} ${figure.text}`,
  );

const linesOf = (spec: { lines: string[] }): string[] => spec.lines;

describe("the skills panel's rows", () => {
  test("a kept page and a shipped one are told apart by their mark, and by nothing else", () => {
    const [keptRow, shippedRow] = skillPanelRows(
      [kept("run-book"), shipped()],
      new Map(),
    );

    expect(keptRow).toMatchObject({
      key: "run-book",
      label: "run-book",
      icon: "article",
    });
    expect(shippedRow).toMatchObject({ key: "jujutsu", icon: "extension" });
    for (const row of [keptRow, shippedRow])
      expect((row as { place?: string }).place).toBeUndefined();
  });

  test("only a kept page spends the use figures, and a shipped one spends none", () => {
    const [keptRow, shippedRow] = skillPanelRows(
      [kept("run-book"), shipped()],
      new Map(),
    );

    expect(markedOf(keptRow)).toEqual(["visibility 4", "history now"]);

    expect(figuresOf(shippedRow)).toEqual([]);
  });

  test("the figures pack left, so a page with fewer of them starts at the first", () => {
    const [keptRow, shippedRow] = skillPanelRows(
      [kept("run-book"), shipped()],
      new Map([["run-book", 2]]),
    );

    expect(markedOf(keptRow)).toEqual(["visibility 4", "hub 2", "history now"]);
    expect(figuresOf(shippedRow)).toEqual([]);
  });

  test("a tie count leads both kinds of page, kept or shipped", () => {
    const ties = new Map([
      ["run-book", 2],
      ["jujutsu", 2],
    ]);
    const [keptRow, shippedRow] = skillPanelRows(
      [kept("run-book"), shipped()],
      ties,
    );

    expect(markedOf(shippedRow)).toEqual(["hub 2"]);
    expect(markedOf(keptRow)).toContain("hub 2");
  });

  test("the tie figure appears only where there is one, so an orphan says nothing", () => {
    const [tied, orphan] = skillPanelRows(
      [kept("release-day"), kept("stray-page")],
      new Map([
        ["release-day", 2],
        ["stray-page", 0],
      ]),
    );

    expect(markedOf(tied)).toEqual(["visibility 4", "hub 2", "history now"]);
    expect(markedOf(orphan)).toEqual(["visibility 4", "history now"]);
  });

  test("a row stays one line, because a page's own line runs to 400 characters", () => {
    const [row] = skillPanelRows(
      [kept("run-book", { description: "x".repeat(400) })],
      new Map(),
    );
    expect((row as { description?: string }).description).toBeUndefined();
  });
});

describe("the words the pane prints under a page", () => {
  test("a kept page says why it exists, and once", () => {
    expect(graphLinesOf(kept("run-book"), [], [])).toEqual([
      "kept because: it took an hour to work out",
    ]);
  });

  test("a shipped page owes no reason line, and the pane does not restate who ships it", () => {
    const lines = graphLinesOf(shipped(), [], []);

    expect(lines).toEqual([]);
  });

  test("the relations are named in both directions, and a hole is named as one", () => {
    const neighbours: SkillNeighbour[] = [
      { page: kept("deploy-freeze"), direction: "out", kind: "declared" },
      { page: kept("memory"), direction: "in", kind: "mention" },
    ];

    const lines = graphLinesOf(kept("run-book"), neighbours, ["gone-page"]);

    expect(lines).toContain("read with: → deploy-freeze");

    expect(lines).toContain("read with: ← memory (named in its text)");
    expect(lines).toContain(
      "points at a skill this session does not carry: gone-page",
    );
  });

  test("the ties a pane names are bounded, because the band is a strip", () => {
    const neighbours: SkillNeighbour[] = Array.from(
      { length: NEIGHBOURS_SHOWN + 4 },
      (_unused, at) => ({
        page: kept(`page-${String(at)}`),
        direction: "out",
        kind: "declared",
      }),
    ) as SkillNeighbour[];

    const ties = graphLinesOf(kept("run-book"), neighbours, []).filter((line) =>
      line.startsWith("read with:"),
    );
    expect(ties).toHaveLength(NEIGHBOURS_SHOWN);
  });
});
