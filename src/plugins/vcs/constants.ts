import type { ToolsetRef } from "../core/lib/plugin/toolsets";

import type { BadgeVariant } from "adwaita-gpuix";

import type { RevsetDef } from "./types";

const DEFAULT_REVSET_LABEL = "Stack";

export const REVSETS: readonly RevsetDef[] = [
  { label: DEFAULT_REVSET_LABEL, revset: "ancestors(@, 50) ~ root()" },
  { label: "Heads", revset: "visible_heads()" },
  { label: "Conflicts", revset: "conflicts()" },
  { label: "Mine", revset: "mine()" },
  { label: "Tracked", revset: "bookmarks()" },
  { label: "Recent", revset: "committer_date(after:'30 days ago')" },
];

export const DEFAULT_REVSET: RevsetDef =
  REVSETS.find((def) => def.label === DEFAULT_REVSET_LABEL) ?? REVSETS[0];

export const BANNER_REVSET = "::";
export const BANNER_WEEKS = 26;
export const BANNER_FEED_COUNT = 12;

export const FALLBACK_PAGE_ROWS = 10;

export const VCS_LOG_TOOL = "vcs-log";
export const VCS_FILE_DIFF_TOOL = "vcs-file-diff";
export const VCS_FILE_HISTORY_TOOL = "vcs-file-history";
export const VCS_FILE_HISTORY_SHOW_TOOL = "vcs-file-history-show";
export const VCS_CONFLICTS_TOOL = "vcs-conflicts";
export const VCS_OPLOG_TOOL = "vcs-oplog";
export const VCS_DESCRIBE_TOOL = "vcs-describe";
export const VCS_NEW_TOOL = "vcs-new";
export const VCS_SQUASH_TOOL = "vcs-squash";
export const VCS_FILE_SPLIT_TOOL = "vcs-file-split";
export const VCS_HUNK_LIST_TOOL = "vcs-hunk-list";
export const VCS_HUNK_SPLIT_TOOL = "vcs-hunk-split";

export const VCS_TOOL_NAMES: readonly string[] = [
  VCS_LOG_TOOL,
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_FILE_HISTORY_SHOW_TOOL,
  VCS_CONFLICTS_TOOL,
  VCS_OPLOG_TOOL,
  VCS_DESCRIBE_TOOL,
  VCS_NEW_TOOL,
  VCS_SQUASH_TOOL,
  VCS_FILE_SPLIT_TOOL,
  VCS_HUNK_LIST_TOOL,
  VCS_HUNK_SPLIT_TOOL,
];
export const VCS_TOOL_LABELS: Record<string, string> = {
  [VCS_LOG_TOOL]: "VCS log",
  [VCS_FILE_DIFF_TOOL]: "VCS diff",
  [VCS_FILE_HISTORY_TOOL]: "VCS file history",
  [VCS_FILE_HISTORY_SHOW_TOOL]: "VCS file at revision",
  [VCS_CONFLICTS_TOOL]: "VCS conflicts",
  [VCS_OPLOG_TOOL]: "VCS operation log",
  [VCS_DESCRIBE_TOOL]: "VCS describe",
  [VCS_NEW_TOOL]: "VCS new change",
  [VCS_SQUASH_TOOL]: "VCS squash",
  [VCS_FILE_SPLIT_TOOL]: "VCS file split",
  [VCS_HUNK_LIST_TOOL]: "VCS hunk list",
  [VCS_HUNK_SPLIT_TOOL]: "VCS hunk split",
};

export const NO_DESCRIPTION = "(no description)";

export function hasNoDescription(description: string): boolean {
  const line = (description.split("\n")[0] ?? "").trim();
  return line.length === 0 || line === NO_DESCRIPTION;
}

export const SHORT_CHANGE_ID = 8;

export const SHORT_OP_ID = 8;

export const PANEL_LIST_CAP = 200;

export const PANEL_FILE_ROWS = 6;

export const OPLOG_PANEL_ROWS = 200;

export const STAMP_CHARS = 16;

export const SHORT_GRAPH_ID = 12;

export const MAX_GRAPH_LANES = 6;

export const OP_PATCH_CACHE = 32;

export const VCS_BADGE_VARIANTS: Readonly<Record<string, BadgeVariant>> = {
  selected: "default",
  after: "default",
  before: "secondary",
  remaining: "secondary",
  "working copy": "warning",
  placement: "secondary",
};

export const VCS_TOOLSET: ToolsetRef = {
  name: "vcs",
  summary:
    "Read and change this repository's stack of changes, with patches, file history, conflicts and its change history",
};
