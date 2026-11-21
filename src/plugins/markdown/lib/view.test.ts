import { describe, expect, test } from "vitest";

import {
  changesLineOf,
  documentFigureOf,
  documentPreviewOf,
  documentRowsOf,
  isMarkdownCommand,
} from "./view";
import { MARKDOWN_EDIT_TOOL, MARKDOWN_WRITE_TOOL } from "../constants";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { DocumentFigure } from "../types";

const FIGURE: DocumentFigure = {
  status: "shown",
  path: "",
  text: "# Plan\n\nShip the pane.\n",
  lines: 3,
  words: 6,
  chars: 30,
  applied: 0,
  refused: 0,
  changes: [],
  error: "",
};

const item = (over: Partial<ToolTranscriptItem> = {}): ToolTranscriptItem => ({
  kind: "tool",
  id: "c-md",
  toolCallId: "t-md",
  name: MARKDOWN_WRITE_TOOL,
  args: {},
  status: "ok",
  output: "",
  details: FIGURE,
  ...over,
});

describe("which calls this plugin draws", () => {
  test("the two moves on the buffer", () => {
    expect(isMarkdownCommand(MARKDOWN_WRITE_TOOL)).toBe(true);
    expect(isMarkdownCommand(MARKDOWN_EDIT_TOOL)).toBe(true);
    expect(isMarkdownCommand("MARKDOWN-WRITE")).toBe(true);
  });

  test("no load, no save: there is no file behind this pane", () => {
    expect(isMarkdownCommand("markdown-load")).toBe(false);
    expect(isMarkdownCommand("markdown-save")).toBe(false);
    expect(isMarkdownCommand("write")).toBe(false);
    expect(isMarkdownCommand("read")).toBe(false);
  });
});

describe("reading a stored figure", () => {
  test("a figure written whole is read whole", () => {
    expect(documentFigureOf(FIGURE)).toEqual(FIGURE);
  });

  test("a change list that is not a list is a figure this build refuses to draw", () => {
    expect(documentFigureOf({ ...FIGURE, changes: undefined })).toBeNull();
    expect(documentFigureOf({ ...FIGURE, changes: "two changes" })).toBeNull();
  });

  test("a change whose fields went missing is read as blanks, and the list keeps its length", () => {
    const read = documentFigureOf({
      ...FIGURE,
      changes: [
        { find: "a", replace: "b", applied: true, count: 1, reason: "" },
        { find: null },
      ],
    });

    expect(read?.changes.length).toBe(2);
    expect(read?.changes[0]?.replace).toBe("b");
    expect(read?.changes[1]).toEqual({
      find: "",
      replace: "",
      applied: false,
      count: 0,
      reason: "",
    });
  });

  test("a status this build has no word for is a figure it refuses to draw", () => {
    expect(documentFigureOf({ ...FIGURE, status: "pending" })).toBeNull();
    expect(documentFigureOf(null)).toBeNull();
    expect(documentFigureOf("plan")).toBeNull();
  });
});

describe("the header's one line", () => {
  test("a call still running says the thing it is doing", () => {
    expect(
      documentPreviewOf(item({ status: "running", details: undefined })),
    ).toBe("writing the document");
    expect(
      documentPreviewOf(
        item({
          status: "running",
          name: MARKDOWN_EDIT_TOOL,
          details: undefined,
        }),
      ),
    ).toBe("editing the document");
  });

  test("a page that landed states the measures it wrote", () => {
    expect(documentPreviewOf(item())).toBe("3 lines · 6 words");
  });

  test("an edit adds its own counts, and keeps the measures", () => {
    const edited: DocumentFigure = {
      ...FIGURE,
      applied: 2,
      refused: 1,
      changes: [
        { find: "a", replace: "b", applied: true, count: 1, reason: "" },
        { find: "c", replace: "d", applied: true, count: 1, reason: "" },
        {
          find: "e",
          replace: "f",
          applied: false,
          count: 2,
          reason: "found 2 times",
        },
      ],
    };

    expect(
      documentPreviewOf(item({ name: MARKDOWN_EDIT_TOOL, details: edited })),
    ).toBe("2 of 3 changes · 3 lines · 6 words");
  });

  test("a refusal takes the line, in the first sentence of the reason", () => {
    const refused: DocumentFigure = {
      ...FIGURE,
      status: "refused",
      error:
        "found 2 times — the text has to stand in one place. Nothing moved.",
    };

    expect(documentPreviewOf(item({ details: refused }))).toBe(
      "found 2 times — the text has to stand in one place.",
    );
  });

  test("an empty buffer says so, in fewer words than the answer spends", () => {
    expect(
      documentPreviewOf(
        item({ details: { ...FIGURE, status: "empty", lines: 0, chars: 0 } }),
      ),
    ).toBe("the buffer holds no markup");
  });

  test("a call this plugin has no figure for states nothing", () => {
    expect(documentPreviewOf(item({ details: undefined }))).toBe("");
  });
});

describe("the change rows", () => {
  const changes = [
    {
      find: "the  pane",
      replace: "the page",
      applied: true,
      count: 1,
      reason: "",
    },
    {
      find: "plan",
      replace: "x",
      applied: false,
      count: 3,
      reason: "found 3 times",
    },
  ];

  test("an edit's changes stand one per row, each with what became of it", () => {
    const rows = documentRowsOf({ ...FIGURE, changes, applied: 1, refused: 1 });

    expect(rows.length).toBe(2);
    expect(rows[0]?.primary).toBe("the pane");
    expect(rows[0]?.secondary).toBe("the page");
    expect(rows[0]?.badge).toBe("applied");
    expect(rows[1]?.secondary).toBe("found 3 times");
    expect(rows[1]?.badge).toBe("refused");
    expect(rows[1]?.tone).toBe("warn");
  });

  test("a refused change says how many places its text stands, which is the caller's next move", () => {
    const rows = documentRowsOf({ ...FIGURE, changes });

    expect(rows[1]?.trailing).toBe("3 places");
    expect(rows[0]?.trailing).toBe("");
  });

  test("a write has no rows, because it answers with no list", () => {
    expect(documentRowsOf(FIGURE)).toEqual([]);
    expect(documentRowsOf(null)).toEqual([]);
  });
});

describe("the answer's own figures", () => {
  test("a call with no changes says nothing about changes", () => {
    expect(changesLineOf(FIGURE)).toBe("");
  });

  test("an edit counts both sides", () => {
    expect(
      changesLineOf({
        ...FIGURE,
        applied: 2,
        refused: 1,
        changes: [
          { find: "a", replace: "b", applied: true, count: 1, reason: "" },
          { find: "c", replace: "d", applied: true, count: 1, reason: "" },
          {
            find: "e",
            replace: "f",
            applied: false,
            count: 0,
            reason: "not found",
          },
        ],
      }),
    ).toBe("2 applied, 1 refused");
  });
});
