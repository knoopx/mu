import { describe, expect, test } from "bun:test";
import {
  VCS_FILE_HISTORY_TOOL,
  VCS_LOG_TOOL,
  VCS_NEW_TOOL,
  VCS_OPLOG_TOOL,
  VCS_SQUASH_TOOL,
} from "../constants";
import { isLaneRow, laneRowsOf } from "./graphRows";
import { vcsToolViewOf } from "./toolView";
import type {
  HistoryRow,
  LogRow,
  VcsFileHistoryDetails,
  VcsLogDetails,
  VcsOplogDetails,
  VcsSquashDetails,
  VcsNewDetails,
} from "../types";

const row = (over: Partial<LogRow> = {}): LogRow => ({
  change: "lwkqvtz4pwus",
  commit: "41c0d7b2f9ae",
  author: "knoopx@example.com",
  date: "2026-11-14 12:41:07 +0100",
  description: "fix(vcs): draw the log as the history it is",
  parents: "7ce44a19bd08",
  current: true,
  bookmarks: "main, origin/main",
  tags: "v0.9",
  ...over,
});

const logDetails = (rows: readonly LogRow[]): VcsLogDetails => ({
  rev: "ancestors(@, 2)",
  status: "ok",
  commit_count: rows.length,
  rows: [...rows],
  error: "",
});

const viewOf = (
  tool: string,
  args: Record<string, unknown>,
  details: unknown,
) => vcsToolViewOf(tool, args, details, "ok");

const lane = (
  index: number,
  rows: readonly unknown[],
): Record<string, unknown> => {
  const row = rows[index];
  expect(typeof row === "object" && row !== null && "revision" in row).toBe(
    true,
  );
  return (row ?? {}) as Record<string, unknown>;
};

describe("a log answer read as a history", () => {
  const view = viewOf(
    VCS_LOG_TOOL,
    { rev: "ancestors(@, 2)" },
    logDetails([
      row(),
      row({
        change: "nz3xkq7wvpml",
        commit: "7ce44a19bd08",
        parents: "",
        current: false,
        bookmarks: "",
        tags: "",
      }),
    ]),
  );

  test("each row carries the ids its lane joins", () => {
    const rows = view?.rows ?? [];
    expect(rows.every(isLaneRow)).toBe(true);

    expect(lane(0, rows).revision).toBe("41c0d7b2f9ae");
    expect(lane(0, rows).parents).toEqual(["7ce44a19bd08"]);
  });

  test("the row's own figures are the ones a one-line row prints", () => {
    const rows = view?.rows ?? [];
    expect(lane(0, rows).names).toEqual(["main", "origin/main", "v0.9"]);
    expect(lane(0, rows).when).toBe("2026-11-14 12:41");
    expect(lane(0, rows).author).toBe("knoopx@example.com");
    expect(lane(0, rows).current).toBe(true);

    expect(lane(1, rows).names).toEqual([]);
  });

  test("the header's cells are facts about the repo, not about how the call was asked", () => {
    const view = viewOf(
      VCS_LOG_TOOL,
      { rev: "@", format: "full" },
      logDetails([row()]),
    );
    expect(view?.cells.map((cell) => cell.label)).toEqual(["rev"]);

    const named = viewOf(
      VCS_LOG_TOOL,
      { rev: "", bookmark: "release" },
      logDetails([row()]),
    );
    expect(named?.cells.map((cell) => `${cell.label} ${cell.value}`)).toEqual([
      "rev ancestors(@, 2)",
      "bookmark release",
    ]);
  });

  test("asked oldest-first, the answer is a table: the diagram runs along history", () => {
    const reversed = viewOf(
      VCS_LOG_TOOL,
      { rev: "ancestors(@, 2)", oldest_first: true },
      logDetails([row(), row({ change: "nz3xkq7wvpml" })]),
    );
    for (const lane of reversed?.rows ?? [])
      expect(isLaneRow(lane)).toBe(false);
    expect(laneRowsOf(reversed?.rows ?? [])).toBeNull();
  });

  test("an answer recorded before the tool carried parents still folds, and draws as a table", () => {
    const before = logDetails([row()]);
    const ancient = {
      ...before,
      commit_count: 2,
      rows: [
        {
          change: "lwkqvtz4pwus",
          commit: "41c0d7b2f9ae",
          author: "knoopx@example.com",
          date: "2026-11-14 12:41:07 +0100",
          description: "fix(vcs): draw the log as the history it is",
          bookmarks: "",
          tags: "",
          files: "",
        },
        {
          change: "nz3xkq7wvpml",
          commit: "7ce44a19bd08",
          author: "knoopx@example.com",
          date: "2026-11-13 09:12:03 +0100",
          description:
            "feat(vcs): the lane diagram, read off the rows an answer holds",
          bookmarks: "",
          tags: "",
          files: "",
        },
      ],
    };
    const folded = viewOf(VCS_LOG_TOOL, { rev: "@" }, ancient);
    expect(folded?.rows).toHaveLength(2);
    expect(laneRowsOf(folded?.rows ?? [])).toBeNull();
  });
});

describe("a file's history read as the lineage of the path", () => {
  const touch = (
    index: number,
    over: Partial<HistoryRow> = {},
  ): HistoryRow => ({
    hash: ["6658045d1684", "b2f9d47a0c11", "129a96152da0", "31d1e6d70659"][
      index
    ]!,
    change: ["xsxlrnrqrrnw", "ovqvqxqnkzyot", "rolkmwqqzrqu", "suywnypuzmsz"][
      index
    ]!,
    author: "knoopx@example.com",
    date: `2026-11-1${String(5 - index)} 12:12:11 +0100`,
    current: index === 0,
    subject: `fix(lenses): the reading of a search, pass ${String(index)}`,
    ...over,
  });

  const detailsOf = (rows: readonly HistoryRow[]): VcsFileHistoryDetails => ({
    path: "src/plugins/lenses/lib/lenses/search.ts",
    status: "ok",
    revision_count: rows.length,
    rows: [...rows],
    error: "",
  });

  const view = viewOf(
    VCS_FILE_HISTORY_TOOL,
    { path: "src/plugins/lenses/lib/lenses/search.ts" },
    detailsOf([touch(0), touch(1), touch(2), touch(3)]),
  );

  test("each revision joins the state of the path before it", () => {
    const rows = view?.rows ?? [];
    expect(rows.every(isLaneRow)).toBe(true);

    expect(lane(0, rows).revision).toBe("6658045d1684");

    expect(lane(0, rows).parents).toEqual(["b2f9d47a0c11"]);
    expect(laneRowsOf(rows)?.laneCount).toBe(1);
  });

  test("the oldest state in the answer ends the lane", () => {
    const specs = laneRowsOf(view?.rows ?? [])?.specs ?? [];
    expect(specs.map((spec) => spec.node.routes.length > 0)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  test("the revision the working copy stands on is the accent dot", () => {
    expect(
      laneRowsOf(view?.rows ?? [])?.specs.map((spec) => spec.picked),
    ).toEqual([true, false, false, false]);
  });

  test("a row keeps the number the model was answered with", () => {
    const specs = laneRowsOf(view?.rows ?? [])?.specs ?? [];
    expect(specs.map((spec) => spec.position)).toEqual([
      "#1",
      "#2",
      "#3",
      "#4",
    ]);

    expect(specs.map((spec) => spec.id)).toEqual([
      "xsxlrnrqrrnw",
      "ovqvqxqnkzyot",
      "rolkmwqqzrqu",
      "suywnypuzmsz",
    ]);
  });

  test("one revision that touched the file is still its own history", () => {
    const single = viewOf(
      VCS_FILE_HISTORY_TOOL,
      { path: "src/a.ts" },
      detailsOf([touch(0)]),
    );
    const lanes = laneRowsOf(single?.rows ?? []);
    expect(lanes?.specs).toHaveLength(1);
    expect(lanes?.specs[0]?.id).toBe("xsxlrnrqrrnw");
  });
});

describe("a fold answered as one change that took another", () => {
  const args = {
    from: "nz3xkq7wvpml",
    into: "lwkqvtz4pwus",
    message: "docs(readme): what the changes scenes show",
  };

  const folded = (over: Partial<VcsSquashDetails> = {}): VcsSquashDetails => ({
    from: "nz3xkq7wvpml",
    into: "lwkqvtz4pwus",
    source_commit: "7ce44a19bd08",
    source_change: "nz3xkq7wvpml",
    commit: "2b7f60d4ac19",
    change: "lwkqvtz4pwus",
    previous_commit: "41c0d7b2f9ae",
    previous_change: "lwkqvtz4pwus",
    message: "docs(readme): what the changes scenes show",
    conflicts: false,
    status: "ok",
    error: "",
    ...over,
  });

  const view = viewOf(VCS_SQUASH_TOOL, args, folded());

  test("the header names the two revisions the fold joined", () => {
    expect(view?.cells.map((cell) => `${cell.label} ${cell.value}`)).toEqual([
      "from nz3xkq7wvpml",
      "into lwkqvtz4pwus",
      "commit 2b7f60d4ac19",
    ]);
  });

  test("the change that was folded away keeps its row, beside the state it left", () => {
    expect(
      (view?.rows ?? []).map(
        (row) => `${row.id} ${row.primary} ${row.secondary}`,
      ),
    ).toEqual([
      "folded nz3xkq7wvpml 7ce44a19bd08",
      "was lwkqvtz4pwus 41c0d7b2f9ae",
    ]);
  });

  test("the description that landed stands as the card's text", () => {
    expect(view?.content).toBe("docs(readme): what the changes scenes show");
    expect(view?.headline).toBe("");
    expect(view?.note).toBe("");
  });

  test("a fold that left the merged change conflicted says so without failing the write", () => {
    const conflicted = viewOf(
      VCS_SQUASH_TOOL,
      args,
      folded({ conflicts: true }),
    );
    expect(conflicted?.headline).toBe("conflicted");
    expect(conflicted?.status).toBe("ok");
  });

  test("an answer that resolved nothing keeps the revisions as they were asked", () => {
    const missed = viewOf(
      VCS_SQUASH_TOOL,
      { ...args, from: "qwzrtxwqvnml" },
      folded({
        from: "qwzrtxwqvnml",
        source_commit: "",
        source_change: "",
        commit: "",
        change: "",
        previous_commit: "",
        previous_change: "",
        message: "",
        status: "failed",
        error: "cannot resolve revision qwzrtxwqvnml",
      }),
    );
    expect(missed?.cells.map((cell) => `${cell.label} ${cell.value}`)).toEqual([
      "from qwzrtxwqvnml",
      "into lwkqvtz4pwus",
    ]);
    expect(missed?.rows).toEqual([]);
    expect(missed?.content).toBe("");
    expect(missed?.note).toBe("cannot resolve revision qwzrtxwqvnml");
  });
});

describe("an answer that opened a change for the work to land in", () => {
  const args = {
    message: "feat(vcs): open a change before the work starts",
  };

  const opened = (over: Partial<VcsNewDetails> = {}): VcsNewDetails => ({
    parent: "",
    insert_after: "",
    parent_change: "lwkqvtz4pwus",
    parent_git: "41c0d7b2f9ae",
    commit: "9f3c1a7b2d40",
    change: "xk7qmpvztwru",
    previous_commit: "41c0d7b2f9ae",
    previous_change: "lwkqvtz4pwus",
    message: "feat(vcs): open a change before the work starts",
    parent_empty: false,
    outcome: "created",
    status: "ok",
    error: "",
    ...over,
  });

  const view = viewOf(VCS_NEW_TOOL, args, opened());

  test("the header names the change that stands on the one below it", () => {
    expect(view?.cells.map((cell) => `${cell.label} ${cell.value}`)).toEqual([
      "parent lwkqvtz4pwus",
      "commit 9f3c1a7b2d40",
    ]);
    expect(view?.headline).toBe("opened a change");
  });

  test("the new change and the change under it each keep a row", () => {
    expect(
      (view?.rows ?? []).map(
        (row) => `${row.id} ${row.primary} ${row.secondary}`,
      ),
    ).toEqual([
      "open xk7qmpvztwru 9f3c1a7b2d40",
      "parent lwkqvtz4pwus 41c0d7b2f9ae",
    ]);
  });

  test("the intent the change was opened with stands as the card's text", () => {
    expect(view?.content).toBe(
      "feat(vcs): open a change before the work starts",
    );
    expect(view?.note).toBe("");
  });

  test("the empty change under the new one is named as litter", () => {
    const litter = viewOf(VCS_NEW_TOOL, args, opened({ parent_empty: true }));
    expect(litter?.rows[1]?.badge).toBe("empty");
    expect(litter?.note).toContain("holds no work");
  });

  test("an empty change with no description took the message instead of a new change", () => {
    const described = viewOf(
      VCS_NEW_TOOL,
      args,
      opened({ change: "lwkqvtz4pwus", outcome: "described" }),
    );
    expect(described?.headline).toBe("described the open change");
    expect(described?.cells.map((cell) => cell.label)).toEqual(["commit"]);
    expect(
      (described?.rows ?? []).map((row) => `${row.id} ${row.primary}`),
    ).toEqual(["open lwkqvtz4pwus", "was lwkqvtz4pwus"]);
  });

  test("a working copy already holding an open described change writes nothing", () => {
    const open = viewOf(
      VCS_NEW_TOOL,
      args,
      opened({
        change: "lwkqvtz4pwus",
        message: "docs(readme): what the changes scenes show",
        outcome: "already-open",
        status: "empty",
      }),
    );
    expect(open?.headline).toBe("the change is already open");
    expect(open?.rows).toHaveLength(1);
    expect(open?.rows[0]?.badge).toBe("empty");
    expect(open?.note).toContain("already an open empty change");
    expect(open?.content).toBe("");
  });

  test("a change asked for in the middle of the stack says where it was inserted", () => {
    const placed = viewOf(
      VCS_NEW_TOOL,
      { ...args, insertAfter: "nz3xkq7wvpml" },
      opened({ insert_after: "nz3xkq7wvpml" }),
    );
    expect(placed?.cells.map((cell) => `${cell.label} ${cell.value}`)).toEqual([
      "insert after nz3xkq7wvpml",
      "parent lwkqvtz4pwus",
      "commit 9f3c1a7b2d40",
    ]);
  });
});

describe("the operation log read as a history", () => {
  const details: VcsOplogDetails = {
    status: "ok",
    op_count: 2,
    rows: [
      {
        op: "01k3f9c2",
        time: "2026-11-14 12:41:07 - 2026-11-14 12:41:07",
        parents: "01k3f9b7",
        description: "abandon change 1c7f9a44",
      },
      {
        op: "01k3f9b7",
        time: "2026-11-14 12:38:55 - 2026-11-14 12:38:55",
        parents: "",
        description: "snapshot working copy",
      },
    ],
    error: "",
  };

  test("an operation joins the one under it, and its time keeps one column", () => {
    const view = viewOf(VCS_OPLOG_TOOL, { limit: 2 }, details);
    const rows = view?.rows ?? [];
    expect(rows.every(isLaneRow)).toBe(true);
    expect(lane(0, rows).parents).toEqual(["01k3f9b7"]);
    expect(lane(0, rows).when).toBe("2026-11-14 12:41");

    expect(laneRowsOf(rows)?.specs.map((spec) => spec.picked)).toEqual([
      false,
      false,
    ]);
  });
});
