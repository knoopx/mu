import { describe, expect, test } from "bun:test";
import { PANEL_REVISION_ROWS, REVISION_LINE_CHARS } from "../constants";
import type { SkillRevision, SkillRow } from "../types";
import { pageFactsOf, revisionRowsOf, revisionWordOf } from "./revisions";

const page = (over: Partial<SkillRow> = {}): SkillRow => ({
  name: "run-book",
  description: "how this repository is run",
  body: "the steps as the shelf holds them now",
  origin: "written",
  plugin: "",
  reason: "it took an hour to work out and it will be needed again",
  sessionId: "sess-7",
  related: [],
  version: 3,
  createdAt: 1_600_000_000_000,
  updatedAt: 1_700_000_000_000,
  accessedAt: 0,
  accessCount: 2,
  ...over,
});

const revision = (
  version: number,
  action: SkillRevision["action"],
  over: Partial<SkillRevision> = {},
): SkillRevision => ({
  name: "run-book",
  version,
  action,
  writeReason: `the ${action} at v${String(version)}`,
  sessionId: "sess-7",
  createdAt: 1_700_000_000_000 - version * 3_600_000,
  description: `the line as it stood at v${String(version)}`,
  body: `the steps as they stood at v${String(version)}`,
  ...over,
});

const pastOf = (
  versions: readonly number[],
  actions: Partial<Record<number, SkillRevision["action"]>> = {},
): SkillRevision[] =>
  [...versions]
    .sort((a, b) => b - a)
    .map((version) =>
      revision(
        version,
        actions[version] ?? (version === 1 ? "write" : "replace"),
      ),
    );

describe("the pane beside the pages", () => {
  test("a version left open for one page is not carried onto the next", () => {
    const facts = pageFactsOf({
      page: page({ name: "deploy-freeze", version: 4 }),
      revisions: pastOf([1, 2, 3]).map((entry) => ({
        ...entry,
        name: "deploy-freeze",
      })),
      picked: { name: "run-book", version: 3 },
      focused: false,
      emptyText: "",
    });

    expect(facts.at).toBe(0);
    expect(facts.chosen).toBe(3);
    expect(facts.name).toBe("deploy-freeze");
  });

  test("the list shows a handful and the bar counts the whole past", () => {
    const facts = pageFactsOf({
      page: page({ version: 10 }),
      revisions: pastOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      picked: null,
      focused: true,
      emptyText: "",
    });
    expect(facts.rows).toHaveLength(PANEL_REVISION_ROWS);
    expect(facts.total).toBe(10);
    expect(facts.chosen).toBe(10);
    expect(facts.live).toBe(10);
    expect(facts.standing).toBe(true);
  });

  test("a past shorter than the page's number still counts its own number", () => {
    const facts = pageFactsOf({
      page: page({ version: 40 }),
      revisions: pastOf([39, 40]),
      picked: null,
      focused: false,
      emptyText: "",
    });
    expect(facts.total).toBe(40);
    expect(facts.rows).toHaveLength(2);
  });

  test("the text under the list is the text that version wrote", () => {
    const facts = pageFactsOf({
      page: page({ version: 3, body: "the steps as the shelf holds them now" }),
      revisions: pastOf([1, 2, 3]),
      picked: { name: "run-book", version: 2 },
      focused: true,
      emptyText: "",
    });
    expect(facts.chosen).toBe(2);
    expect(facts.standing).toBe(false);
    expect(facts.body).toBe("the steps as they stood at v2");
    expect(facts.line).toBe("the line as it stood at v2");
  });

  test("the standing version's text is the shelf's own page, not a snapshot of it", () => {
    const facts = pageFactsOf({
      page: page({ version: 3, body: "the steps as the shelf holds them now" }),
      revisions: pastOf([1, 2, 3]),
      picked: null,
      focused: false,
      emptyText: "",
    });
    expect(facts.standing).toBe(true);
    expect(facts.body).toBe("the steps as the shelf holds them now");

    expect(facts.line).toBe("how this repository is run");
  });

  test("a dropped page keeps its page, and says the shelf no longer holds it", () => {
    const facts = pageFactsOf({
      page: undefined,

      revisions: pastOf([1, 2, 3], { 3: "forget" }).map((entry) =>
        entry.version === 3 ? { ...entry, writeReason: "" } : entry,
      ),
      picked: { name: "run-book", version: 3 },
      focused: true,
      emptyText: "move the cursor onto a page to read it",
    });

    expect(facts.name).toBe("run-book");
    expect(facts.rows.map((row) => row.label)).toContain("v3 · dropped");
    expect(facts.standing).toBe(false);
    expect(facts.live).toBe(3);
    expect(facts.chosen).toBe(3);
    expect(facts.body).toBe("the steps as they stood at v3");
  });

  test("a version whose snapshot cannot be read keeps its row and loses its page", () => {
    const facts = pageFactsOf({
      page: page({ version: 3 }),
      revisions: pastOf([1, 2, 3]).map((entry) =>
        entry.version === 2 ? { ...entry, body: "", description: "" } : entry,
      ),
      picked: { name: "run-book", version: 2 },
      focused: false,
      emptyText: "",
    });
    expect(facts.rows).toHaveLength(3);
    expect(facts.body).toBe("");
    expect(facts.unreadable).toBe(true);

    expect(facts.rows[1]?.label).toBe("v2 · replaced");
    expect(facts.rows[1]?.reason).toBe("the replace at v2");
  });

  test("a page this build ships has a page and no writes, and the pane says so by shape", () => {
    const facts = pageFactsOf({
      page: page({
        name: "jujutsu",
        origin: "build",
        plugin: "vcs",
        reason: "",
        version: 1,
      }),
      revisions: [],
      picked: null,
      focused: false,
      emptyText: "a page this build ships has no writes of its own",
    });

    expect(facts.rows).toHaveLength(0);
    expect(facts.body).toBe("the steps as the shelf holds them now");
    expect(facts.standing).toBe(true);
    expect(facts.emptyText).toBe("");
  });

  test("no page under the cursor is no pane, and the panel's own words say why", () => {
    const facts = pageFactsOf({
      page: undefined,
      revisions: [],
      picked: null,
      focused: false,
      emptyText: "no page matches the words you typed",
    });
    expect(facts.rows).toHaveLength(0);
    expect(facts.at).toBe(-1);
    expect(facts.name).toBe("");
    expect(facts.emptyText).toBe("no page matches the words you typed");
  });
});

describe("a version's row", () => {
  test("the row names the write in the plugin's own words", () => {
    const rows = revisionRowsOf([
      revision(3, "forget"),
      revision(2, "replace"),
      revision(1, "write"),
    ]);

    expect(rows.map((row) => row.label)).toEqual([
      "v3 · dropped",
      "v2 · replaced",
      "v1 · kept",
    ]);
    expect(rows.map((row) => row.icon)).toEqual(["delete", "edit-note", "add"]);
    expect(revisionWordOf("forget")).toBe("dropped");
  });

  test("the page that version carried rides the row", () => {
    const rows = revisionRowsOf(pastOf([2]));
    expect(rows[0]?.description).toBe("the line as it stood at v2");
    expect(rows[0]?.body).toBe("the steps as they stood at v2");
  });

  test("a reason longer than a row is cut to one line, not wrapped to two", () => {
    const [row] = revisionRowsOf([
      revision(2, "write", {
        writeReason: "a".repeat(300),
      }),
    ]);
    expect((row?.reason ?? "").length).toBeLessThanOrEqual(
      REVISION_LINE_CHARS + 1,
    );
    expect(row?.reason).not.toContain("\n");
  });
});
