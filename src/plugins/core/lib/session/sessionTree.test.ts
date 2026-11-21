import { describe, expect, test } from "bun:test";

import type {
  SessionEntry,
  SessionTreeNode,
} from "@earendil-works/pi-coding-agent";
import {
  ascendRow,
  buildTreeModel,
  descendRow,
  entryImagesOf,
  indexRows,
  treeCursorOf,
  type TreeRow,
} from "./sessionTree";

const row = (id: string, parentId: string | null): TreeRow => ({
  id,
  parentId,
  role: "user",
  icon: "person",
  text: id,
  meta: "",
  active: false,
  leaf: false,
  search: id,
});

const rows: TreeRow[] = [
  row("root", null),
  row("branch", "root"),
  row("only", "branch"),
  row("deep", "only"),
  row("sibling", "root"),
];

const index = indexRows(rows);

describe("indexRows", () => {
  test("every row is numbered, and every parent holds its children in order", () => {
    expect(index.at.get("deep")).toBe(3);
    expect(index.childrenOf.get("root")).toEqual(["branch", "sibling"]);
    expect(index.childrenOf.get("branch")).toEqual(["only"]);
  });
});

describe("descendRow", () => {
  test("a fork steps to its first child", () => {
    expect(descendRow(rows, index, 0)).toBe(1);
  });

  test("a run of one-child rows is one jump, down to the leaf", () => {
    expect(descendRow(rows, index, 1)).toBe(3);
  });

  test("a leaf stays put", () => {
    expect(descendRow(rows, index, 3)).toBe(3);
    expect(descendRow(rows, index, 4)).toBe(4);
  });

  test("a cursor on no row at all moves nowhere", () => {
    expect(descendRow(rows, index, 9)).toBeUndefined();
  });
});

describe("ascendRow", () => {
  test("up from a leaf stops at the nearest ancestor with a sibling still below", () => {
    expect(ascendRow(rows, index, 3)).toBe(1);
  });

  test("an ancestor already read past stands above the cursor, so the walk goes on", () => {
    expect(ascendRow(rows, index, 1)).toBe(0);
  });

  test("the top of the tree answers with the row it stands on", () => {
    expect(ascendRow(rows, index, 0)).toBe(0);
  });

  test("a cursor on no row at all moves nowhere", () => {
    expect(ascendRow(rows, index, 9)).toBeUndefined();
  });
});

describe("treeCursorOf", () => {
  test("before anything is stood on, the cursor takes the point the session stands on", () => {
    expect(treeCursorOf(rows, 3, null)).toBe(3);
  });

  test("a rebuild hands the cursor the point it stood on, not the number it had", () => {
    const rebuilt = [rows[4]!, rows[0]!, rows[1]!, rows[3]!, rows[2]!];
    expect(treeCursorOf(rebuilt, 0, "deep")).toBe(3);
  });

  test("a point the filter dropped gives way to the point the session stands on", () => {
    const fewer = rows.filter((row) => row.id !== "deep");
    expect(treeCursorOf(fewer, 1, "deep")).toBe(1);
  });

  test("a point stood on that is still listed keeps the cursor off the leaf", () => {
    expect(treeCursorOf(rows, 0, "branch")).toBe(1);
  });

  test("a leaf standing past the rows is brought back inside them", () => {
    expect(treeCursorOf(rows, 40, null)).toBe(rows.length - 1);
  });

  test("no rows is no cursor", () => {
    expect(treeCursorOf([], 0, "deep")).toBe(0);
  });
});

const T0 = Date.parse("2026-11-19T09:00:00.000Z");

const point = (
  id: string,
  parentId: string | null,
  minutes: number,
  role: "user" | "assistant",
  text: string,
  children: SessionTreeNode[] = [],
): SessionTreeNode =>
  ({
    entry: {
      id,
      parentId,
      type: "message",
      timestamp: new Date(T0 + minutes * 60_000).toISOString(),
      message: { role, content: [{ type: "text", text }] },
    },
    children,
  }) as unknown as SessionTreeNode;

describe("buildTreeModel", () => {
  // a → b → c is the line that was left behind, and c was written after the
  // line the session stands on. a → d → e is the line it stands on.
  const tree: SessionTreeNode[] = [
    point("a", null, 0, "user", "open the strip panel", [
      point("b", "a", 1, "assistant", "reading the three frames", [
        point("c", "b", 50, "user", "no, the preview and not the strip"),
      ]),
      point("d", "a", 3, "assistant", "the strip crops on purpose", [
        point("e", "d", 4, "user", "and the same for the read preview"),
      ]),
    ]),
  ];
  const model = buildTreeModel(tree, "e");

  test("a point stands above the points it led to, and the line stood on reads last", () => {
    expect(model.rows.map((row) => row.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  test("the cursor starts on the last row, which is the point the session stands on", () => {
    expect(model.leafIndex).toBe(model.rows.length - 1);
    expect(model.rows[model.leafIndex]?.leaf).toBe(true);
    expect(model.rows[model.leafIndex]?.id).toBe("e");
  });

  test("the gutter puts one dot on every row, in that row's own place", () => {
    expect(model.graph.map((node) => node.id)).toEqual(
      model.rows.map((row) => row.id),
    );
  });

  test("the line stood on runs down one lane, and the line left behind stands beside it", () => {
    expect(model.laneCount).toBe(2);
    expect(model.graph.map((node) => node.offset)).toEqual([0, 1, 1, 0, 0]);
  });

  test("lines left behind fan out beside the line stood on, the newest left behind nearest", () => {
    const fan: SessionTreeNode[] = [
      point("a", null, 0, "user", "the session opens", [
        point("x", "a", 1, "assistant", "the first line left behind"),
        point("y", "a", 2, "assistant", "the next line left behind"),
        point("d", "a", 3, "assistant", "the line kept"),
      ]),
    ];
    const fanned = buildTreeModel(fan, "d");
    expect(fanned.rows.map((row) => row.id)).toEqual(["a", "x", "y", "d"]);
    expect(fanned.laneCount).toBe(3);
    expect(fanned.graph.map((node) => node.offset)).toEqual([0, 2, 1, 0]);
  });

  test("a filter that hides a point still runs its children down from it", () => {
    const only = buildTreeModel(tree, "e", "user-only");
    expect(only.rows.map((row) => row.id)).toEqual(["a", "c", "e"]);
    expect(only.leafIndex).toBe(2);
    expect(only.graph.map((node) => node.offset)).toEqual([0, 1, 0]);
  });
});

const at = (id: string, entry: Record<string, unknown>): SessionEntry =>
  ({
    ...entry,
    id,
    parentId: null,
    timestamp: "2025-03-04T09:00:00.000Z",
  }) as SessionEntry;

describe("entryImagesOf", () => {
  test("a message the person sent hands back the picture it went with", () => {
    const entry = at("asked", {
      type: "message",
      message: {
        role: "user",
        content: [
          { type: "text", text: "what is in this picture?" },
          { type: "image", data: "aGVsbG8=", mimeType: "image/png" },
        ],
      },
    });
    expect(entryImagesOf(entry)).toEqual([
      { data: "aGVsbG8=", mimeType: "image/png" },
    ]);
  });

  test("a picture with no words with it is still the message's own", () => {
    const entry = at("wordless", {
      type: "message",
      message: {
        role: "user",
        content: [{ type: "image", data: "aGVsbG8=", mimeType: "image/jpeg" }],
      },
    });
    expect(entryImagesOf(entry).map((image) => image.mimeType)).toEqual([
      "image/jpeg",
    ]);
  });

  test("a tool result's pictures stay with the tool", () => {
    const entry = at("screenshot", {
      type: "message",
      message: {
        role: "toolResult",
        toolCallId: "call-1",
        toolName: "browser",
        content: [{ type: "image", data: "aGVsbG8=", mimeType: "image/png" }],
        isError: false,
      },
    });
    expect(entryImagesOf(entry)).toEqual([]);
  });

  test("an extension's custom message keeps the picture it injected", () => {
    const entry = at("injected", {
      type: "custom_message",
      customType: "diagram",
      content: [{ type: "image", data: "aGVsbG8=", mimeType: "image/png" }],
      display: true,
    });
    expect(entryImagesOf(entry)).toEqual([
      { data: "aGVsbG8=", mimeType: "image/png" },
    ]);
  });

  test("a message sent with no pictures, and an entry nobody asked for, both answer none", () => {
    const plain = at("typed", {
      type: "message",
      message: {
        role: "user",
        content: [{ type: "text", text: "keep going" }],
      },
    });
    expect(entryImagesOf(plain)).toEqual([]);
    expect(entryImagesOf(undefined)).toEqual([]);
  });
});
