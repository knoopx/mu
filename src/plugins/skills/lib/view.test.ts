import { describe, expect, test } from "bun:test";

import {
  headLineOf,
  skillsChipsFor,
  skillsChipsOf,
  skillsFigureOf,
  skillsPreviewOf,
  skillsRowsOf,
} from "./view";
import { figureOf } from "./params";
import {
  SKILLS_GRAPH_TOOL,
  SKILLS_LIST_TOOL,
  SKILLS_READ_TOOL,
  SKILLS_SEARCH_TOOL,
  SKILLS_WRITE_TOOL,
} from "../constants";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type {
  SkillFigureEdge,
  SkillFigurePage,
  SkillShelf,
  SkillsFigure,
} from "../types";

const SHELF: SkillShelf = { rows: [], written: 3, built: 2, error: "" };

const page = (
  name: string,
  over: Partial<SkillFigurePage> = {},
): SkillFigurePage => ({
  name,
  description: `${name} does one thing`,
  origin: "written",
  plugin: "",
  reason: "",
  related: [],
  snippet: "",
  version: 1,
  ...over,
});

const edge = (
  from: string,
  to: string,
  over: Partial<SkillFigureEdge> = {},
): SkillFigureEdge => ({
  from,
  to,
  kind: "declared",
  dangling: false,
  ...over,
});

const figure = (parts: Partial<SkillsFigure>): SkillsFigure =>
  figureOf("list", SHELF, parts);

const item = (over: Partial<ToolTranscriptItem> = {}): ToolTranscriptItem => ({
  kind: "tool",
  id: "c-sk",
  toolCallId: "t-sk",
  name: SKILLS_READ_TOOL,
  args: {},
  status: "ok",
  output: "",
  details: null,
  ...over,
});

const valueOf = (
  cells: readonly { label: string; value: string }[],
  label: string,
): string => cells.find((cell) => cell.label === label)?.value ?? "";

describe("reading a stored figure", () => {
  test("a figure written whole is read whole", () => {
    const written = figure({
      kind: "graph",
      query: "release-day",
      held: 5,
      found: 2,
      pages: [page("release-day", { origin: "build", version: 0 })],
      edges: [edge("release-day", "nightly-cleanup", { kind: "mention" })],
      names: ["release-day", "nightly-cleanup"],
      links: 1,
      dangling: 0,
      version: 2,
    });

    expect(skillsFigureOf(written)).toEqual(written);
  });

  test("a field that went missing is a blank, not `undefined`", () => {
    const read = skillsFigureOf({
      status: "ok",
      pages: [],
      edges: [],
      names: ["kept"],
      kind: 7,
      version: "3",
    });

    expect(read?.kind).toBe("read");
    expect(read?.query).toBe("");
    expect(read?.version).toBe(0);
    expect(read?.names).toEqual(["kept"]);
  });

  test("a status this build has no vocabulary for, or a list that is not a list, is refused", () => {
    expect(skillsFigureOf({ status: "listed", names: [] })).toBeNull();
    expect(skillsFigureOf({ status: "ok", names: "kept" })).toBeNull();
    expect(skillsFigureOf(null)).toBeNull();
    expect(skillsFigureOf("a string")).toBeNull();
  });

  test("a page with no name and a tie with no end are dropped, not drawn empty", () => {
    const read = skillsFigureOf({
      status: "ok",
      pages: [page(""), page("kept")],
      edges: [edge("", "kept"), edge("kept", "")],
      names: [],
    });

    expect(read?.pages.map((entry) => entry.name)).toEqual(["kept"]);
    expect(read?.edges).toEqual([]);
  });
});

describe("the header's line", () => {
  test("a list states the shelf and how much of it stands in the body", () => {
    expect(
      headLineOf(
        figure({
          kind: "list",
          pages: [page("release-day")],
          names: ["release-day", "nightly-cleanup", "tag-day"],
        }),
      ),
    ).toBe("the shelf · 1 of 3");

    expect(
      headLineOf(
        figure({
          kind: "list",
          pages: [page("release-day"), page("nightly-cleanup")],
          names: ["release-day", "nightly-cleanup"],
        }),
      ),
    ).toBe("the shelf · 2 pages");
  });

  test("a search states the words and how many of the matches are drawn", () => {
    expect(
      headLineOf(
        figure({
          kind: "search",
          query: "release",
          found: 5,
          pages: [page("release-day"), page("nightly-cleanup")],
        }),
      ),
    ).toBe("release · 2 of 5");
  });

  test("a read names the page it opened", () => {
    expect(
      headLineOf(
        figure({
          kind: "read",
          query: "release-day",
          pages: [page("release-day")],
        }),
      ),
    ).toBe("release-day");
  });

  test("a graph states its ties, and says so when it has none", () => {
    expect(headLineOf(figure({ kind: "graph", links: 4 }))).toBe(
      "the shelf · 4 ties",
    );
    expect(headLineOf(figure({ kind: "graph", links: 0 }))).toBe(
      "the shelf · no ties",
    );
  });
});

describe("the preview line", () => {
  test("a running call says what it is doing", () => {
    expect(
      skillsPreviewOf(
        item({ name: SKILLS_WRITE_TOOL, status: "running", details: null }),
      ),
    ).toBe("writing the page");
  });

  test("a call that found nothing says so in its own words", () => {
    expect(
      skillsPreviewOf(
        item({
          name: SKILLS_SEARCH_TOOL,
          details: figure({ kind: "search", status: "no-results", query: "x" }),
        }),
      ),
    ).toBe("no page holds those words");

    expect(
      skillsPreviewOf(
        item({
          name: SKILLS_LIST_TOOL,
          details: figure({ kind: "list", status: "no-results" }),
        }),
      ),
    ).toBe("nothing on the shelf matches");
  });

  test("a name that misses says there is no such page", () => {
    expect(
      skillsPreviewOf(
        item({
          details: figure({ kind: "read", status: "not-found", query: "typo" }),
        }),
      ),
    ).toBe("no such page");
  });

  test("a conflict carries the reason the store refused it", () => {
    const line = skillsPreviewOf(
      item({
        name: SKILLS_WRITE_TOOL,
        details: figure({
          kind: "write",
          status: "conflict",
          query: "release-day",
          error:
            "it is already on the shelf (v2: the day the release goes out)",
        }),
      }),
    );

    expect(line).toContain("release-day");
    expect(line).toContain("already on the shelf");
  });
});

describe("the chips", () => {
  test("a list carries the shelf's two counts", () => {
    const cells = skillsChipsOf(figure({ kind: "list", kept: 3, shipped: 2 }));

    expect(valueOf(cells, "kept")).toBe("3");
    expect(valueOf(cells, "shipped")).toBe("2");
  });

  test("a graph carries the ties and the dangling names", () => {
    const cells = skillsChipsOf(
      figure({ kind: "graph", links: 3, dangling: 1 }),
    );

    expect(valueOf(cells, "ties")).toBe("3");
    expect(valueOf(cells, "dangling")).toBe("1");

    expect(
      skillsChipsOf(figure({ kind: "graph", links: 1, dangling: 0 })),
    ).toEqual([{ label: "ties", value: "1" }]);
  });

  test("a page the call moved carries its version, and a refusal carries none", () => {
    const cells = skillsChipsOf(
      figure({
        kind: "read",
        version: 2,
        pages: [page("release-day", { version: 2 })],
      }),
    );

    expect(valueOf(cells, "version")).toBe("v2");

    expect(
      skillsChipsOf(
        figure({
          kind: "write",
          status: "conflict",
          version: 2,
          pages: [page("release-day", { version: 2 })],
        }),
      ),
    ).toEqual([]);
  });

  test("the header reads the chips off the call, not off a figure a caller hands it", () => {
    const cells = skillsChipsFor(
      item({ details: figure({ kind: "graph", links: 2, dangling: 0 }) }),
    );

    expect(valueOf(cells, "ties")).toBe("2");
    expect(skillsChipsFor(item({ name: SKILLS_GRAPH_TOOL }))).toEqual([]);
  });
});

describe("the rows", () => {
  test("a list gives one row per page, and says where each one came from", () => {
    const rows = skillsRowsOf(
      figure({
        kind: "list",
        pages: [
          page("release-day", { origin: "written", version: 2 }),
          page("nightly-cleanup", { origin: "build", version: 0 }),
        ],
        names: ["release-day", "nightly-cleanup"],
      }),
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]?.primary).toBe("release-day");
    expect(rows[0]?.secondary).toBe("release-day does one thing");
    expect(rows[0]?.badge).toBe("written");
    expect(rows[0]?.trailing).toBe("v2");
    expect(rows[1]?.badge).toBe("shipped");
    expect(rows[1]?.trailing).toBe("");
  });

  test("a write the shelf accepted names its version once, in the chip", () => {
    const moved = figure({
      kind: "write",
      query: "release-day",
      version: 3,
      pages: [page("release-day", { version: 3, reason: "tag it, then ship" })],
      names: ["release-day"],
    });

    expect(skillsRowsOf(moved)[0]?.trailing).toBe("");
    expect(valueOf(skillsChipsOf(moved), "version")).toBe("v3");
  });

  test("a drop names its version once, in the chip", () => {
    const dropped = figure({
      kind: "forget",
      query: "nightly-cleanup",
      version: 2,
      names: ["nightly-cleanup"],
    });

    expect(skillsRowsOf(dropped).map((row) => row.trailing)).toEqual([""]);
    expect(valueOf(skillsChipsOf(dropped), "version")).toBe("v2");
  });

  test("a refusal prints its version in the row, because its chip goes quiet", () => {
    const refused = figure({
      kind: "write",
      status: "conflict",
      query: "release-day",
      version: 4,
      pages: [page("release-day", { version: 4 })],
      names: ["release-day"],
    });

    expect(skillsRowsOf(refused)[0]?.trailing).toBe("v4");
    expect(skillsChipsOf(refused)).toEqual([]);
  });

  test("a search puts the matched words under the page", () => {
    const rows = skillsRowsOf(
      figure({
        kind: "search",
        query: "release",
        pages: [page("release-day", { snippet: "… tag it, then ship …" })],
        names: ["release-day"],
      }),
    );

    expect(rows[0]?.members).toEqual(["… tag it, then ship …"]);
  });

  test("a read puts the reason the page was kept under its name", () => {
    const rows = skillsRowsOf(
      figure({
        kind: "read",
        pages: [page("release-day", { reason: "asked for twice in one week" })],
        names: ["release-day"],
      }),
    );

    expect(rows[0]?.members).toEqual(["asked for twice in one week"]);
  });

  test("a name that misses falls back to the names the shelf does hold", () => {
    const rows = skillsRowsOf(
      figure({
        kind: "read",
        status: "not-found",
        query: "typo",
        names: ["release-day", "nightly-cleanup"],
      }),
    );

    expect(rows.map((row) => row.primary)).toEqual([
      "release-day",
      "nightly-cleanup",
    ]);
  });

  test("a graph lists its ties, and marks the one that leads nowhere", () => {
    const rows = skillsRowsOf(
      figure({
        kind: "graph",
        edges: [
          edge("release-day", "nightly-cleanup", { kind: "mention" }),
          edge("release-day", "gone-page", { dangling: true }),
        ],
      }),
    );

    expect(rows.map((row) => row.primary)).toEqual([
      "release-day → nightly-cleanup",
      "release-day → gone-page",
    ]);
    expect(rows[0]?.secondary).toBe("named in the text");
    expect(rows[0]?.badge).toBe("");
    expect(rows[1]?.badge).toBe("dangling");
    expect(rows[1]?.tone).toBe("warn");
  });

  test("a list that found nothing draws no rows, and nothing to draw is no rows either", () => {
    expect(
      skillsRowsOf(figure({ kind: "list", status: "no-results" })),
    ).toEqual([]);
    expect(skillsRowsOf(null)).toEqual([]);
  });
});
