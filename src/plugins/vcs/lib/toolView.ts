import {
  hasNoDescription,
  NO_DESCRIPTION,
  SHORT_GRAPH_ID,
  VCS_CONFLICTS_TOOL,
  VCS_DESCRIBE_TOOL,
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_SHOW_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_FILE_SPLIT_TOOL,
  VCS_HUNK_LIST_TOOL,
  VCS_HUNK_SPLIT_TOOL,
  VCS_LOG_TOOL,
  VCS_NEW_TOOL,
  VCS_OPLOG_TOOL,
  VCS_SQUASH_TOOL,
} from "../constants";
import { firstLine } from "../../../utils/truncate";
import { idListOf, nameListOf, stampOf } from "./rowText";
import {
  detailFlag,
  detailList,
  detailNumber,
  detailRecord,
  detailStrings,
  detailText,
  detailWord,
} from "../../core/lib/agent/toolDetails";
import { patchPreviewOf } from "../../core/lib/agent/patchView";
import type {
  ConflictRow,
  HistoryRow,
  HunkRow,
  LogRow,
  OplogRow,
  VcsCell,
  VcsConflictsDetails,
  VcsConflictsParams,
  VcsDescribeDetails,
  VcsDescribeParams,
  VcsFileDiffDetails,
  VcsFileDiffParams,
  VcsFileHistoryDetails,
  VcsFileHistoryParams,
  VcsFileShowDetails,
  VcsFileShowParams,
  VcsFileSplitDetails,
  VcsFileSplitParams,
  VcsHunkListDetails,
  VcsHunkListParams,
  VcsHunkSplitParams,
  VcsLaneRow,
  VcsLogDetails,
  VcsLogParams,
  VcsNewDetails,
  VcsNewParams,
  VcsOplogDetails,
  VcsOplogParams,
  VcsRowView,
  VcsSquashDetails,
  VcsSquashParams,
  VcsSplitDetails,
  VcsToolStatus,
  VcsToolView,
} from "../types";

type Args = Record<string, unknown>;

const STATUSES = [
  "ok",
  "failed",
  "unsupported",
  "empty-selected",
  "empty",
  "none",
  "binary",
] as const satisfies readonly VcsToolStatus[];

interface ErasedViewShape {
  scalars: readonly string[];

  lists: readonly string[];
  fold(args: Args, details: Args, itemStatus: string): VcsToolView;
}

const viewShape = <P, D>(
  scalars: readonly (keyof D & string)[],
  lists: readonly (keyof D & string)[],
  fold: (args: P, details: D, itemStatus: string) => VcsToolView,
): ErasedViewShape => ({
  scalars,
  lists,

  fold: fold as (args: Args, details: Args, itemStatus: string) => VcsToolView,
});

const VIEW_OF_TOOL: ReadonlyMap<string, ErasedViewShape> = new Map([
  [
    VCS_LOG_TOOL,
    viewShape<VcsLogParams, VcsLogDetails>(
      ["rev", "commit_count"],
      ["rows"],
      logView,
    ),
  ],
  [
    VCS_FILE_DIFF_TOOL,
    viewShape<VcsFileDiffParams, VcsFileDiffDetails>(
      ["path", "diff_line_count"],
      [],
      (_args, details, status) => diffView(details, status),
    ),
  ],
  [
    VCS_FILE_HISTORY_TOOL,
    viewShape<VcsFileHistoryParams, VcsFileHistoryDetails>(
      ["path", "revision_count"],
      ["rows"],
      (_args, details, status) => historyView(details, status),
    ),
  ],
  [
    VCS_FILE_HISTORY_SHOW_TOOL,
    viewShape<VcsFileShowParams, VcsFileShowDetails>(
      ["path", "lines"],
      [],
      (_args, details, status) => showView(details, status),
    ),
  ],
  [
    VCS_CONFLICTS_TOOL,
    viewShape<VcsConflictsParams, VcsConflictsDetails>(
      ["rev", "conflict_count", "file_count"],
      ["rows"],
      (_args, details, status) => conflictsView(details, status),
    ),
  ],
  [
    VCS_OPLOG_TOOL,
    viewShape<VcsOplogParams, VcsOplogDetails>(
      ["op_count"],
      ["rows"],
      (args, details, status) => oplogView(args, details, status),
    ),
  ],
  [
    VCS_DESCRIBE_TOOL,
    viewShape<VcsDescribeParams, VcsDescribeDetails>(
      ["commit", "change", "message"],
      [],
      describeView,
    ),
  ],
  [
    VCS_NEW_TOOL,
    viewShape<VcsNewParams, VcsNewDetails>(
      ["commit", "change", "parent_change", "message"],
      [],
      newChangeView,
    ),
  ],
  [
    VCS_SQUASH_TOOL,
    viewShape<VcsSquashParams, VcsSquashDetails>(
      ["from", "into", "commit", "change", "message"],
      [],
      squashView,
    ),
  ],
  [
    VCS_FILE_SPLIT_TOOL,
    viewShape<VcsFileSplitParams, VcsFileSplitDetails>(
      ["rev", "selected_change", "remaining_change"],
      [],
      (args, details, status) =>
        splitView(
          VCS_FILE_SPLIT_TOOL,
          args,
          details,
          status,
          detailText(details.files),
        ),
    ),
  ],
  [
    VCS_HUNK_SPLIT_TOOL,
    viewShape<VcsHunkSplitParams, VcsSplitDetails>(
      ["rev", "selected_change", "remaining_change"],
      [],
      (args, details, status) =>
        splitView(
          VCS_HUNK_SPLIT_TOOL,
          args,
          details,
          status,
          detailStrings(args.hunks).join(", "),
        ),
    ),
  ],
  [
    VCS_HUNK_LIST_TOOL,
    viewShape<VcsHunkListParams, VcsHunkListDetails>(
      ["rev", "hunk_count"],
      ["rows"],
      (_args, details, status) => hunkListView(details, status),
    ),
  ],
]);

export function vcsToolViewOf(
  name: string,
  args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): VcsToolView | null {
  const shape = VIEW_OF_TOOL.get(name.toLowerCase());
  if (shape === undefined) return null;

  const found = detailRecord(details);
  if (found === null) return null;
  if (!shaped(found, shape.scalars, shape.lists)) return null;

  return shape.fold(detailRecord(args) ?? {}, found, itemStatus);
}

function shaped(
  details: Args,
  scalars: readonly string[],
  lists: readonly string[],
): boolean {
  return (
    scalars.every(
      (key) =>
        typeof details[key] === "string" || typeof details[key] === "number",
    ) && lists.every((key) => Array.isArray(details[key]))
  );
}

function view(tool: string, status: VcsToolStatus): VcsToolView {
  return {
    tool,
    status,
    headline: "",
    cells: [],
    rows: [],
    note: "",
    patch: null,
    content: "",
  };
}

const textOf = (value: unknown): string => detailText(value).trim();

const firstLineOf = (value: unknown): string =>
  firstLine(typeof value === "string" ? value : "");

function statusOf(
  details: { status: VcsToolStatus },
  itemStatus: string,
): VcsToolStatus {
  if (itemStatus === "error") return "failed";
  return detailWord(details.status, STATUSES) ?? "ok";
}

function errorOf(details: { error: string }): string {
  return firstLineOf(details.error);
}

function noteFor(
  status: VcsToolStatus,
  details: { error: string },
  empty: string,
): string {
  if (
    status === "failed" ||
    status === "unsupported" ||
    status === "empty-selected"
  )
    return errorOf(details);
  return status === "ok" ? "" : empty;
}

function cellsOf(...pairs: readonly (readonly [string, string])[]): VcsCell[] {
  return pairs
    .filter(([, value]) => value !== "")
    .map(([label, value]) => ({ label, value }));
}

function rowOf(
  key: string,
  primary: string,
  secondary: string,
  badge: string,
  trailing = "",
  quiet = false,
): VcsRowView {
  return {
    key,

    id: key,
    primary,
    secondary,
    badge,
    trailing,
    primaryMuted: quiet,
  };
}

function laneOf(
  row: VcsRowView,
  lane: Omit<VcsLaneRow, keyof VcsRowView>,
): VcsLaneRow {
  return { ...row, ...lane };
}

const graphIdOf = (id: string): string => id.trim().slice(0, SHORT_GRAPH_ID);

const runsForward = (oldestFirst: boolean | undefined): boolean =>
  oldestFirst !== true;

function counted(count: number, one: string): string {
  return `${String(count)} ${count === 1 ? one : `${one}s`}`;
}

function tail(...parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ");
}

const SCOPE_OF = (rev: string): string => (rev === "" ? "(all)" : rev);

function pathLabel(path: string): string {
  return path === "" || path === "*" ? "whole tree" : path;
}

function logView(
  args: VcsLogParams,
  details: VcsLogDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_LOG_TOOL, status);
  const scope = textOf(details.rev);
  const bookmark = textOf(args.bookmark);
  const commits = detailList<LogRow>(details.rows);

  v.cells = cellsOf(["rev", SCOPE_OF(scope)], ["bookmark", bookmark]);
  v.headline = commits.length === 0 ? "" : counted(commits.length, "commit");
  v.rows = commits.map((row) => {
    const quiet = hasNoDescription(row.description);
    const names = nameListOf(row.bookmarks, row.tags);
    const base = rowOf(
      row.change,
      quiet ? NO_DESCRIPTION : firstLineOf(row.description),
      tail(row.author, row.date, row.commit),
      names.join(" "),
      "",
      quiet,
    );
    return runsForward(args.oldest_first)
      ? laneOf(base, {
          revision: graphIdOf(row.commit),

          parents: idListOf(detailText(row.parents)),
          current: row.current === true,
          names,
          author: detailText(row.author),
          when: stampOf(row.date),
        })
      : base;
  });
  v.note =
    status === "ok" && commits.length === 0
      ? `no commits match ${SCOPE_OF(scope)}`
      : noteFor(status, details, `no commits match ${SCOPE_OF(scope)}`);
  return v;
}

function diffView(
  details: VcsFileDiffDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_FILE_DIFF_TOOL, status);
  const path = textOf(details.path);
  const label = pathLabel(path);
  const from = textOf(details.from);
  const to = textOf(details.to);
  const toLabel = to === "" ? "working copy" : to;
  const lines = detailNumber(details.diff_line_count);

  v.cells = cellsOf(
    ["from", textOf(details.from_change)],
    ["from git", textOf(details.from_git)],
    ["to", textOf(details.to_change)],
    ["to git", textOf(details.to_git)],
    ["path", label],
  );
  v.headline =
    status === "ok" && lines > 0 ? `${counted(lines, "line")} of patch` : "";
  const diff = detailText(details.diff);
  v.patch =
    diff.trim() === "" ? null : patchPreviewOf(diff, { fileHeader: true });
  v.note = noteFor(
    status,
    details,
    `no changes for ${label} between ${SCOPE_OF(from)} and ${toLabel}`,
  );
  return v;
}

function lineageOf(ids: readonly string[], index: number): string[] {
  const previous = ids[index + 1] ?? "";
  return previous === "" ? [] : [previous];
}

function historyView(
  details: VcsFileHistoryDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_FILE_HISTORY_TOOL, status);
  const path = textOf(details.path);
  const revisions = detailList<HistoryRow>(details.rows);

  const ids = revisions.map((row) => graphIdOf(row.hash));

  v.cells = cellsOf(["path", path]);

  v.headline =
    revisions.length === 0 ? "" : counted(revisions.length, "revision");
  v.rows = revisions.map((row, index) => {
    const quiet = hasNoDescription(row.subject);
    const base = rowOf(
      row.change === "" ? row.hash : row.change,
      quiet ? NO_DESCRIPTION : firstLineOf(row.subject),
      tail(row.hash, row.author, row.date),

      "",
      `#${String(index + 1)}`,
      quiet,
    );
    return laneOf(base, {
      revision: graphIdOf(row.hash),
      parents: lineageOf(ids, index),
      current: row.current === true,

      names: [],
      author: detailText(row.author),
      when: stampOf(row.date),
    });
  });
  v.note = noteFor(status, details, `no revisions touch ${path}`);
  return v;
}

function showView(
  details: VcsFileShowDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_FILE_HISTORY_SHOW_TOOL, status);
  const path = textOf(details.path);
  const lines = detailNumber(details.lines);

  v.cells = cellsOf(
    ["hash", textOf(details.hash)],
    ["change", textOf(details.change)],
    ["path", path],
    ["lines", lines === 0 ? "" : String(lines)],
  );
  v.headline = status === "ok" ? counted(lines, "line") : "";
  v.content = status === "binary" ? "" : detailText(details.content);
  v.note = noteFor(
    status,
    details,
    status === "binary"
      ? `${path} is binary`
      : `${path} is empty at this revision`,
  );
  return v;
}

function conflictsView(
  details: VcsConflictsDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const files = detailList<ConflictRow>(details.rows);
  const revisions = detailNumber(details.conflict_count);
  const clean = status === "none" || (status === "ok" && files.length === 0);
  const v = view(VCS_CONFLICTS_TOOL, clean ? "none" : status);

  v.cells = cellsOf(
    ["rev", SCOPE_OF(textOf(details.rev))],
    ["revisions", revisions === 0 ? "" : String(revisions)],
  );
  v.headline = clean
    ? ""
    : tail(
        counted(files.length, "file"),
        `${counted(revisions, "revision")} conflicted`,
      );
  v.rows = files.map((row) =>
    rowOf(
      row.change,
      row.path,
      tail(row.commit, row.sides),
      row.working_copy ? "working copy" : "commit",
    ),
  );
  v.note = clean ? "no conflicts found" : noteFor(status, details, "");
  return v;
}

function oplogView(
  args: VcsOplogParams,
  details: VcsOplogDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_OPLOG_TOOL, status);
  const ops = detailList<OplogRow>(details.rows);

  v.headline = ops.length === 0 ? "" : counted(ops.length, "operation");
  v.rows = ops.map((row) => {
    const base = rowOf(row.op, firstLineOf(row.description), row.time, "");
    return runsForward(args.oldest_first)
      ? laneOf(base, {
          revision: graphIdOf(row.op),
          parents: idListOf(detailText(row.parents)),
          current: false,
          names: [],
          author: "",
          when: stampOf(row.time),
        })
      : base;
  });
  v.note = noteFor(status, details, "no operations in the op log");
  return v;
}

function describeView(
  args: VcsDescribeParams,
  details: VcsDescribeDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_DESCRIBE_TOOL, status);
  const change = textOf(details.change);
  const commit = textOf(details.commit);
  const asked = textOf(args.hash);
  const previousChange = textOf(details.previous_change);
  const previousCommit = textOf(details.previous_commit);
  const message = textOf(details.message);
  const rewritten = previousChange !== "" && previousChange !== change;

  const askedIsThisChange =
    asked !== "" && change.toLowerCase().startsWith(asked.toLowerCase());
  v.cells = askedIsThisChange
    ? cellsOf(["change", change], ["commit", commit])
    : cellsOf(["rev", asked], ["change", change], ["commit", commit]);
  v.headline = "";

  v.rows = rewritten ? [rowOf("was", previousChange, previousCommit, "")] : [];
  v.content = status === "ok" ? message : "";

  v.note =
    status === "ok"
      ? message === ""
        ? NO_DESCRIPTION
        : ""
      : noteFor(status, details, "");
  return v;
}

const NEW_OUTCOMES = ["created", "described", "already-open"] as const;

function newChangeView(
  args: VcsNewParams,
  details: VcsNewDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_NEW_TOOL, status);
  const outcome = detailWord(details.outcome, NEW_OUTCOMES) ?? "created";
  const change = textOf(details.change);
  const commit = textOf(details.commit);
  const previousChange = textOf(details.previous_change);
  const parent =
    textOf(details.parent_change) === ""
      ? textOf(args.parent)
      : textOf(details.parent_change);
  const after = textOf(args.insertAfter);
  const parentEmpty = detailFlag(details.parent_empty, false);
  const message = textOf(details.message);
  const opened = outcome === "created" || outcome === "described";

  v.cells = cellsOf(
    ["insert after", after],
    ["parent", outcome === "created" ? parent : ""],
    ["commit", commit],
  );
  v.headline =
    status === "ok" || status === "empty"
      ? outcome === "created"
        ? "opened a change"
        : outcome === "described"
          ? "described the open change"
          : "the change is already open"
      : "";

  v.rows = [
    rowOf("open", change, commit, status === "empty" ? "empty" : ""),
    ...(outcome === "created"
      ? [
          rowOf(
            "parent",
            parent,
            textOf(details.parent_git),
            parentEmpty ? "empty" : "",
          ),
        ]
      : []),
    ...(outcome === "described"
      ? [rowOf("was", previousChange, textOf(details.previous_commit), "")]
      : []),
  ].filter((row) => row.primary !== "" || row.secondary !== "");

  v.content = status === "ok" ? message : "";
  v.note =
    status === "ok" || status === "empty"
      ? outcome === "already-open"
        ? "the working copy is already an open empty change: the work belongs in it, or name a parent to open one elsewhere"
        : outcome === "created" && parentEmpty
          ? `the change below (${parent}) holds no work: an empty change in the line is litter`
          : message === "" && opened
            ? NO_DESCRIPTION
            : ""
      : noteFor(status, details, "");
  return v;
}

function squashView(
  args: VcsSquashParams,
  details: VcsSquashDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_SQUASH_TOOL, status);
  const askedFrom = textOf(args.from);
  const askedInto = textOf(args.into);
  const sourceChange = textOf(details.source_change);
  const previousChange = textOf(details.previous_change);
  const commit = textOf(details.commit);
  const message = textOf(details.message);
  const conflicts = detailFlag(details.conflicts, false);

  v.cells = cellsOf(
    ["from", sourceChange === "" ? askedFrom : sourceChange],
    ["into", previousChange === "" ? askedInto : previousChange],
    ["commit", commit],
  );
  v.headline = status === "ok" && conflicts ? "conflicted" : "";

  v.rows = [
    rowOf("folded", sourceChange, textOf(details.source_commit), ""),
    rowOf("was", previousChange, textOf(details.previous_commit), ""),
  ].filter((row) => row.primary !== "" || row.secondary !== "");
  v.content = status === "ok" ? message : "";

  v.note =
    status === "ok"
      ? message === ""
        ? NO_DESCRIPTION
        : ""
      : noteFor(status, details, "");
  return v;
}

function splitView(
  tool: string,
  args: VcsFileSplitParams | VcsHunkSplitParams,
  details: VcsSplitDetails,
  itemStatus: string,
  scope: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(tool, status);
  const files = scope;
  const selectedChange = textOf(details.selected_change);
  const remainingChange = textOf(details.remaining_change);

  const rev = textOf(details.rev);
  const change = textOf(details.change);

  v.cells = cellsOf(
    ["rev", rev],
    ["git", textOf(details.git)],
    ["change", change === rev ? "" : change],
    [tool === VCS_FILE_SPLIT_TOOL ? "files" : "hunks", files],
    ["insert_after", textOf(details.insert_after)],
  );
  v.headline = status === "ok" ? "split into 2 changes" : "";

  v.rows = [
    rowOf("selected", selectedChange, textOf(details.selected_git), ""),
    rowOf("remaining", remainingChange, textOf(details.remaining_git), ""),
  ].filter((row) => row.primary !== "" || row.secondary !== "");
  v.note = noteFor(status, details, "the selected fileset matched no hunks");
  return v;
}

function hunkListView(
  details: VcsHunkListDetails,
  itemStatus: string,
): VcsToolView {
  const status = statusOf(details, itemStatus);
  const v = view(VCS_HUNK_LIST_TOOL, status);
  const rev = textOf(details.rev);
  const hunks = detailList<HunkRow>(details.rows);
  const files = new Set(
    hunks.map((row) => row.file).filter((file) => file !== ""),
  );

  v.cells = cellsOf(
    ["rev", rev],
    ["git", textOf(details.git)],
    ["change", textOf(details.change)],

    ["files", files.size === 0 ? "" : String(files.size)],
  );
  v.headline = hunks.length === 0 ? "" : counted(hunks.length, "hunk");

  v.rows = hunks.map((row) =>
    rowOf(row.hunk, row.file, `${row.before} → ${row.after}`, row.type),
  );
  v.note = noteFor(status, details, `no hunks for ${SCOPE_OF(rev)}`);
  return v;
}
