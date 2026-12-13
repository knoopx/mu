import type { NuCall, NuParam } from "../../core/nu/commands/api";
import { nuOf } from "../../core/nu/lib/values";
import { one, on } from "../../core/nu/commands/define";

import type { CommandApi } from "../../core/lib/plugin/manifest";
import { VCS_LOG_TOOL } from "../constants";
import { failed, noRepo, type VcsBlank } from "../lib/answer";
import { numberOf, switchOf, wordOf } from "../lib/params";
import { jjRoot, runLog } from "../lib/ops";
import type { VcsLogDetails } from "../types";

/**
 * The run: the call in, the value out. The rows are the answer, and the surface
 * that needs words renders them from the value.
 */
async function runVcsLog(call: NuCall): Promise<VcsLogDetails> {
  const rev = wordOf(call, "rev") ?? "";
  const blank: VcsBlank<VcsLogDetails> = {
    rev,
    commit_count: 0,
    rows: [],
  };

  if (jjRoot() === null) return noRepo(blank);

  const found = await runLog({
    rev,
    bookmark: wordOf(call, "bookmark"),
    limit: numberOf(call, "limit"),
    offset: numberOf(call, "offset"),
    oldestFirst: switchOf(call, "oldest_first"),
  });
  if (found.status === "failed") return failed(blank, found.error);

  return {
    ...blank,
    status: found.status,
    commit_count: found.rows.length,
    rows: found.rows,
    error: "",
  };
}

const params: readonly NuParam[] = [
  one(
    "rev",
    "string",
    false,
    "What to list: a change id, a commit hash, a bookmark, or a revision expression (for example `@`, `@-`, `ancestors(@, 10)`). Empty lists everything.",
  ),
  one(
    "bookmark",
    "string",
    false,
    "Bookmark name. Lists the commits that bookmark points at. If `rev` is also given, both limits apply.",
  ),
  on("oldest_first", "List oldest first — the default is newest first."),
  one("limit", "int", false, "Cap on commits (default 25)."),
  one("offset", "int", false, "Skip the first N commits (default 0)."),
];

export const vcsLogCommand: CommandApi = {
  name: VCS_LOG_TOOL,
  icon: "list",
  label: "VCS log",
  description:
    "List commits, with change ids, authors, dates, and bookmarks. With no scope it lists everything. `@` is the working-copy change, `@-` its parent. `rev` takes a change id, a commit hash, a bookmark, or a revision expression; `bookmark` lists the commits one bookmark points at. Use `+ <rev>` to limit the list to a commit hash, or a revision such as `@`, `@-`, or `ancestors(@, 10)`.",
  promptSnippet:
    "List commits, with change ids, authors, dates, and bookmarks. With no scope it lists everything.",
  promptGuidelines: [
    "Use vcs-log, vcs-file-diff, and vcs-file-history to read repository state. Read-only: nothing in the repository changes.",
  ],
  executionMode: "parallel",
  params,
  run: async (call) => nuOf(await runVcsLog(call)),
};
