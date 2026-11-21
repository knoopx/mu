import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_LOG_TOOL } from "../constants";
import { failedResult, noRepoResult, type VcsBlank } from "../lib/answer";
import { limitParam, offsetParam, oldestFirstParam } from "../lib/params";
import { jjRoot, runLog } from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsLogDetails, VcsLogParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  rev: Type.Optional(
    Type.String({
      description:
        "What to list: a change id, a commit hash, a bookmark, or a revision expression (for example `@`, `@-`, `ancestors(@, 10)`). Empty lists everything.",
    }),
  ),
  bookmark: Type.Optional(
    Type.String({
      description:
        "Bookmark name. Lists the commits that bookmark points at. If `rev` is also given, both limits apply.",
    }),
  ),
  oldest_first: oldestFirstParam(),
  limit: limitParam("commits"),
  offset: offsetParam("commits"),
});

async function executeVcsLog(
  params: VcsLogParams,
): Promise<AgentToolResult<VcsLogDetails>> {
  const blank: VcsBlank<VcsLogDetails> = {
    rev: params.rev ?? "",
    commit_count: 0,
    rows: [],
  };

  if (jjRoot() === null) return noRepoResult(blank);

  const found = await runLog({
    rev: params.rev,
    bookmark: params.bookmark,
    limit: params.limit,
    offset: params.offset,
    oldestFirst: params.oldest_first,
  });

  if (found.status === "failed") return failedResult(blank, found.error);

  const scope = found.revset.length > 0 ? found.revset : "(all)";
  const text =
    found.rows.length === 0
      ? `no commits match ${scope}`
      : blocks(
          "",
          tableOf(
            found.rows.map((row) => ({
              change: row.change,
              commit: row.commit,
              author: row.author,
              date: row.date,
              description: row.description,

              bookmarks: row.bookmarks,
              tags: row.tags,
            })),
          ),
        );

  return toolResult(text, {
    ...blank,
    status: found.status,
    commit_count: found.rows.length,
    rows: found.rows,
    error: "",
  });
}

export const vcsLogTool: PluginTool<typeof Parameters, VcsLogDetails> = {
  name: VCS_LOG_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "list",
  label: "VCS log",
  description:
    "Lists the commits in the repository. Each row gives the change id, the commit hash, " +
    "the author, the date, the first line of the description, and any bookmarks or tags " +
    "pointing at that commit. Use `rev` to limit the list to a change id, a commit hash, " +
    "a bookmark, or a revision expression such as `@`, `@-`, or `ancestors(@, 10)`. Use " +
    "`bookmark` to list the commits of one bookmark. With no scope it lists everything. " +
    "Read-only: nothing in the repository changes.",
  promptSnippet: "List commits, with change ids, authors, dates, and bookmarks",
  promptGuidelines: [
    "Use vcs-log, vcs-file-diff, and vcs-file-history to read repository state. Do not run repository commands in bash.",
    "Scope the list with `rev` and limit it with `limit`. An unscoped log lists the whole repository.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsLog(params);
  },
};
