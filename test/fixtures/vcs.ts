import {
  VCS_DESCRIBE_TOOL,
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_LOG_TOOL,
  VCS_OPLOG_TOOL,
} from "../../src/plugins/vcs/constants";
import { MAX_PATCH_ROWS } from "../../src/plugins/core/lib/agent/patchView";
import type {
  HistoryRow,
  LogRow,
  OplogRow,
  VcsDescribeDetails,
  VcsFileDiffDetails,
  VcsFileHistoryDetails,
  VcsLogDetails,
  VcsOplogDetails,
} from "../../src/plugins/vcs/types";
import { patchRows } from "./patch";
import { toolCallFixture, type ToolFixture } from "./tool";

export const DESCRIBE_SUBJECT =
  "fix(ai/FileTree): empty folders show no chevron and take no todo";

export const DESCRIBE_BODY = [
  "- a folder with nothing in it draws no chevron and takes no click",
  "- the todo count is read off the tree, not off the row under the cursor",
];

const MESSAGE = [DESCRIBE_SUBJECT, "", ...DESCRIBE_BODY].join("\n");

const answerOf = (details: VcsDescribeDetails): string =>
  [
    `commit        change        message  status`,
    `${details.commit}  ${details.change}  ${DESCRIBE_SUBJECT}  ok`,
  ].join("\n");

const CHANGED = "msrwzmxunmvy";
const COMMIT = "8c1f4ba20d7e";

const describeDetails = (
  over: Partial<VcsDescribeDetails> = {},
): VcsDescribeDetails => ({
  commit: COMMIT,
  change: CHANGED,
  previous_commit: "1a7ce90b4f22",
  previous_change: CHANGED,
  message: MESSAGE,
  status: "ok",
  error: "",
  ...over,
});

export const VCS_DESCRIBE_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-describe",
  VCS_DESCRIBE_TOOL,
  { hash: CHANGED, message: MESSAGE },
  "ok",
  answerOf(describeDetails()),
  { details: describeDetails() },
);

export const VCS_DESCRIBE_REWRITTEN_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-describe-rewritten",
  VCS_DESCRIBE_TOOL,
  { hash: "@", message: MESSAGE },
  "ok",
  answerOf(describeDetails({ change: "qkpwunvmsrzt" })),
  {
    details: describeDetails({
      change: "qkpwunvmsrzt",
      previous_change: CHANGED,
    }),
  },
);

export const VCS_DESCRIBE_EMPTY_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-describe-empty",
  VCS_DESCRIBE_TOOL,
  { hash: CHANGED, message: " " },
  "ok",
  answerOf(describeDetails({ message: "" })),
  { details: describeDetails({ message: "" }) },
);

export const FILE_DIFF_PATH = "src/plugins/core/lib/composer/panelHeight.ts";

export const FILE_DIFF_ROWS = patchRows(MAX_PATCH_ROWS + 12, FILE_DIFF_PATH);

export const FILE_DIFF_HIDDEN = FILE_DIFF_ROWS.length - MAX_PATCH_ROWS;

const fileDiffDetails = (): VcsFileDiffDetails => ({
  from: "@-",
  to: "@",
  path: FILE_DIFF_PATH,
  from_git: "1a7ce90b4f22",
  from_change: "vkvyrlskqkpu",
  to_git: COMMIT,
  to_change: CHANGED,
  status: "ok",
  diff_line_count: FILE_DIFF_ROWS.length,
  diff: FILE_DIFF_ROWS.join("\n"),
  error: "",
});

export const VCS_FILE_DIFF_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-file-diff",
  VCS_FILE_DIFF_TOOL,
  { path: FILE_DIFF_PATH, from: "@-", to: "@" },
  "ok",
  [
    `commit        change        path  status`,
    `${COMMIT}  ${CHANGED}  ${FILE_DIFF_PATH}  ok`,
  ].join("\n"),
  { details: fileDiffDetails() },
);

export const VCS_DESCRIBE_FAILED_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-describe-failed",
  VCS_DESCRIBE_TOOL,
  { hash: "zzzzzzzz", message: MESSAGE },
  "error",
  `cannot resolve revision zzzzzzzz in /home/dana/work/mu`,
  {
    details: describeDetails({
      commit: "",
      change: "",
      previous_commit: "",
      previous_change: "",
      message: "",
      status: "failed",
      error: "cannot resolve revision zzzzzzzz in /home/dana/work/mu",
    }),
  },
);

export const LOG_AUTHOR = "dana@example.com";

export const LOG_DESCRIPTIONS = [
  "fix(vcs): draw the log as the history it is",
  "feat(vcs): read a change's parents in the same jj pass as its description",
  "docs(readme): what the two panels are for",
  "",
];

const change = (
  index: number,
  changeId: string,
  commit: string,
  parents: string,
  bookmarks: string,
  over: Partial<LogRow> = {},
): LogRow => ({
  change: changeId,
  commit,
  author: LOG_AUTHOR,
  date: `2026-11-14 12:${String(41 - index * 7).padStart(2, "0")}:07 +0100`,
  description: LOG_DESCRIPTIONS[index] ?? "",
  parents,
  current: index === 0,
  bookmarks,
  tags: "",
  ...over,
});

export const LOG_ROWS: LogRow[] = [
  change(0, "lwkqvtz4pwus", "41c0d7b2f9ae", "7ce44a19bd08", ""),
  change(1, "nz3xkq7wvpml", "7ce44a19bd08", "563c2add2d1f", ""),
  change(2, "xuxtywxwsupv", "563c2add2d1f", "31d1e6d70659", "main"),
  change(3, "suywnypuzmsz", "31d1e6d70659", "", ""),
];

const logDetails = (rows: readonly LogRow[], rev: string): VcsLogDetails => ({
  rev,
  status: "ok",
  commit_count: rows.length,
  rows: [...rows],
  error: "",
});

const logText = (rows: readonly LogRow[]): string =>
  [
    "change        commit        author  date  description  bookmarks",
    ...rows.map(
      (row) =>
        `${row.change}  ${row.commit}  ${row.author}  ${row.date}  ${row.description}  ${row.bookmarks}`,
    ),
  ].join("\n");

export const VCS_LOG_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-log",
  VCS_LOG_TOOL,
  { rev: "ancestors(@, 4)", limit: 4 },
  "ok",
  logText(LOG_ROWS),
  { details: logDetails(LOG_ROWS, "ancestors(@, 4)") },
);

export const LOG_FILTERED_ROWS: LogRow[] = Array.from(
  { length: 8 },
  (_, index) =>
    change(
      index,
      `minechange${String(index)}`,
      `c${String(index)}c${String(index)}c${String(index)}c${String(index)}`,
      `notinlog${String(index)}a`,
      "",
      {
        description: `fix(vcs): a change of mine, picked out of the history ${String(index)}`,
      },
    ),
);

export const VCS_LOG_FILTERED_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-log-filtered",
  VCS_LOG_TOOL,
  { rev: "mine()", limit: 8 },
  "ok",
  logText(LOG_FILTERED_ROWS),
  { details: logDetails(LOG_FILTERED_ROWS, "mine()") },
);

export const LOG_SINGLE_ROWS: LogRow[] = [
  change(0, "nnuszwkqwvrv", "e05e3a7f0d3a", "b7d9c2f41a6e", "", {
    description: "",
  }),
];

export const VCS_LOG_SINGLE_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-log-single",
  VCS_LOG_TOOL,
  { rev: "@" },
  "ok",
  logText(LOG_SINGLE_ROWS),
  { details: logDetails(LOG_SINGLE_ROWS, "@") },
);

export const OPLOG_ROWS: OplogRow[] = [
  {
    op: "01k3f9c2",
    time: "2026-11-14 12:41:07 - 2026-11-14 12:41:07",
    parents: "01k3f9a4",
    description: "undo",
  },
  {
    op: "01k3f9b7",
    time: "2026-11-14 12:38:55 - 2026-11-14 12:38:55",
    parents: "01k3f9a4",
    description: "abandon change 1c7f9a44",
  },
  {
    op: "01k3f9a4",
    time: "2026-11-14 12:31:12 - 2026-11-14 12:31:12",
    parents: "01k3f8x1",
    description: "describe change 6d1c4b0a",
  },
  {
    op: "01k3f8x1",
    time: "2026-11-14 12:22:40 - 2026-11-14 12:22:40",
    parents: "",
    description: "rebase 4 changes onto main",
  },
];

export const HISTORY_PATH = "src/plugins/lenses/lib/lenses/search.ts";

export const HISTORY_ROWS: HistoryRow[] = [
  {
    hash: "6658045d1684",
    change: "xsxlrnrqrrnw",
    author: "dana@example.com",
    date: "2026-11-15 12:12:11 +0100",
    current: true,
    subject: "feat: add board pane views, calendar plugin and duckdb pane",
  },
  {
    hash: "b2f9d47a0c11",
    change: "ovqvqxqnkzyot",
    author: "dana@example.com",
    date: "2026-11-14 12:15:52 +0100",
    current: false,
    subject:
      "refactor(log): header chips, row ids and answer rows for every tool",
  },
  {
    hash: "129a96152da0",
    change: "rolkmwqqzrqu",
    author: "dana@example.com",
    date: "2026-11-13 09:41:20 +0100",
    current: false,
    subject: "",
  },
  {
    hash: "31d1e6d70659",
    change: "suywnypuzmsz",
    author: "dana@example.com",
    date: "2026-11-12 18:02:44 +0100",
    current: false,
    subject:
      "fix(lenses): a search's hits ride the header, not a tally per group",
  },
];

export const VCS_FILE_HISTORY_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-file-history",
  VCS_FILE_HISTORY_TOOL,
  { path: HISTORY_PATH, limit: 20 },
  "ok",
  [
    "#  hash          change        author  date  subject",
    ...HISTORY_ROWS.map(
      (row, index) =>
        `${String(index + 1)}  ${row.hash}  ${row.change}  ${row.author}  ${row.date}  ${row.subject}`,
    ),
  ].join("\n"),
  {
    details: {
      path: HISTORY_PATH,
      status: "ok",
      revision_count: HISTORY_ROWS.length,
      rows: HISTORY_ROWS,
      error: "",
    } satisfies VcsFileHistoryDetails,
  },
);

export const VCS_OPLOG_ITEM: ToolFixture = toolCallFixture(
  "call-vcs-oplog",
  VCS_OPLOG_TOOL,
  { limit: 4 },
  "ok",
  [
    "op            when        description",
    ...OPLOG_ROWS.map((row) => `${row.op}  ${row.time}  ${row.description}`),
  ].join("\n"),
  {
    details: {
      status: "ok",
      op_count: OPLOG_ROWS.length,
      rows: OPLOG_ROWS,
      error: "",
    } satisfies VcsOplogDetails,
  },
);
