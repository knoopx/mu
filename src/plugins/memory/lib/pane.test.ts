import { describe, expect, test } from "bun:test";

import { paneFactsOf } from "./pane";
import { revisionRowsOf } from "./revisions";
import { PANEL_REVISION_ROWS } from "../constants";
import type { Concept, MemoryRevision, MemorySnapshot } from "../types";

const snapshot = (version: number, details: string): MemorySnapshot => ({
  name: "one",
  kind: "fact",
  scope: "project",
  projectId: "/repo",
  summary: `summary at v${String(version)}`,
  details,
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version,
  createdAt: 0,
  updatedAt: 0,
  sessionId: "",
  writeReason: "",
});

const revision = (
  version: number,
  over: Partial<MemoryRevision> = {},
): MemoryRevision => ({
  version,
  action: version === 1 ? "create" : "update",
  at: version * 1000,
  reason: `write ${String(version)}`,
  sessionId: `sess-${String(version)}`,
  summary: `summary at v${String(version)}`,
  snapshot: snapshot(version, `body at v${String(version)}`),
  ...over,
});

const concept = (over: Partial<Concept> = {}): Concept => ({
  name: "one",
  kind: "fact",
  scope: "project",
  projectId: "/repo",
  summary: "one routing line",
  details: "the whole record",
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version: 3,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  sessionId: "",
  writeReason: "",
  ...over,
});

const three = (): MemoryRevision[] => [revision(3), revision(2), revision(1)];

describe("the pane's facts", () => {
  test("the newest version is the one on screen, and it is the record as it stands", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: three(),
      picked: null,
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.chosen).toBe(3);
    expect(facts.live).toBe(3);
    expect(facts.at).toBe(0);
    expect(facts.snapshot?.details).toBe("body at v3");
    expect(facts.priorMissing).toBe(false);
  });

  test("the cursor walks the list, and the page turns with it", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: three(),
      picked: { name: "one", version: 2 },
      view: "words",
      focused: true,
      emptyText: "no record",
    });

    expect(facts.at).toBe(1);
    expect(facts.chosen).toBe(2);
    expect(facts.focused).toBe(true);
  });

  test("a press moves the page, and it is remembered for that record", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: three(),
      picked: { name: "one", version: 2 },
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.chosen).toBe(2);
    expect(facts.snapshot?.details).toBe("body at v2");

    expect(facts.change.unchanged).toBe(false);
    expect(facts.change.patch).toContain("body at v1");
    expect(facts.change.patch).toContain("body at v2");
  });

  test("a press made on another record does not move this one's page", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: three(),
      picked: { name: "other", version: 1 },
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.chosen).toBe(3);
  });

  test("a version is measured against the one before it, not the next row on the list", () => {
    const facts = paneFactsOf({
      concept: concept({ version: 40 }),
      revisions: [revision(40), revision(38)],
      picked: { name: "one", version: 40 },
      view: "change",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.priorMissing).toBe(true);

    expect(facts.change.patch.startsWith("--- /dev/null")).toBe(true);
  });

  test("a version that wrote no words leaves the pane with no change to draw", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: [
        revision(3, { snapshot: { ...snapshot(2, "body at v2"), version: 3 } }),
        revision(2),
        revision(1),
      ],
      picked: { name: "one", version: 3 },
      view: "change",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.change.unchanged).toBe(true);
    expect(facts.change.patch).toBe("");
  });

  test("a version whose snapshot cannot be read keeps its row and has no page", () => {
    const facts = paneFactsOf({
      concept: concept(),
      revisions: [revision(3, { snapshot: null }), revision(2), revision(1)],
      picked: { name: "one", version: 3 },
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.snapshot).toBeNull();
    expect(facts.change.unchanged).toBe(true);
    expect(facts.rows[0]?.readable).toBe(false);
    expect(facts.rows[1]?.readable).toBe(true);
  });

  test("the list is a cut and the count says what it is a cut of", () => {
    const many = Array.from({ length: 12 }, (_, i) => revision(12 - i));
    const facts = paneFactsOf({
      concept: concept({ version: 12 }),
      revisions: many,
      picked: null,
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.rows.length).toBe(PANEL_REVISION_ROWS);
    expect(facts.total).toBe(12);
    expect(facts.rows[0]?.label).toBe("v12 · changed");
  });

  test("a version the cap cut off the list leaves the cursor on the newest row", () => {
    const many = Array.from({ length: 12 }, (_, i) => revision(12 - i));
    const facts = paneFactsOf({
      concept: concept({ version: 12 }),
      revisions: many,
      picked: { name: "one", version: 3 },
      view: "words",
      focused: true,
      emptyText: "no record",
    });

    expect(facts.at).toBe(0);
    expect(facts.chosen).toBe(12);
    expect(facts.total).toBe(12);
  });

  test("no record under the cursor is a pane that says so, not an empty box", () => {
    const facts = paneFactsOf({
      concept: undefined,
      revisions: [],
      picked: null,
      view: "words",
      focused: false,
      emptyText: "move the cursor onto a record to read it",
    });

    expect(facts.name).toBe("");
    expect(facts.rows).toEqual([]);
    expect(facts.emptyText).toBe("move the cursor onto a record to read it");
  });

  test("a record with no history at all is drawn from the record's own version", () => {
    const facts = paneFactsOf({
      concept: concept({ version: 1 }),
      revisions: [],
      picked: null,
      view: "words",
      focused: false,
      emptyText: "no record",
    });

    expect(facts.chosen).toBe(1);
    expect(facts.total).toBe(1);
    expect(facts.snapshot).toBeNull();
  });
});

describe("the version rows the band reads", () => {
  test("every version is a row keyed by its number, with the reason it was written", () => {
    const listed = revisionRowsOf([revision(3), revision(2), revision(1)]);

    expect(listed.map((row) => row.key)).toEqual(["3", "2", "1"]);
    expect(listed.map((row) => row.reason)).toEqual([
      "write 3",
      "write 2",
      "write 1",
    ]);
    expect(listed.map((row) => row.readable)).toEqual([true, true, true]);
  });

  test("the row words each version by what it did", () => {
    const listed = revisionRowsOf([revision(2), revision(1)]);
    expect(listed.map((row) => row.label)).toEqual([
      "v2 · changed",
      "v1 · written",
    ]);
    expect(listed.map((row) => row.icon)).toEqual(["edit-note", "add"]);
  });

  test("a version whose snapshot is gone says so, so the pane can say why", () => {
    const [row] = revisionRowsOf([revision(2, { snapshot: null })]);
    expect(row?.readable).toBe(false);
  });
});
