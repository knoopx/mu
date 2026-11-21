import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_FILE_HISTORY_TOOL } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  type VcsBlank,
} from "../lib/answer";
import { limitParam, offsetParam } from "../lib/params";
import { jjRoot, runFileHistory } from "../lib/ops";
import { tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsFileHistoryDetails, VcsFileHistoryParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  path: Type.String({
    description:
      "The file to trace (absolute, or relative to the working directory), or a revision — a change id, a commit hash, a bookmark, or a revision expression.",
  }),
  limit: limitParam("revisions", 20),
  offset: offsetParam("revisions"),
});

async function executeVcsFileHistory(
  params: VcsFileHistoryParams,
): Promise<AgentToolResult<VcsFileHistoryDetails>> {
  const path = params.path.trim();
  const blank: VcsBlank<VcsFileHistoryDetails> = {
    path,
    revision_count: 0,
    rows: [],
  };

  if (path.length === 0) return missingResult(blank, "path");
  if (jjRoot() === null) return noRepoResult(blank);

  const found = await runFileHistory(path, params.limit, params.offset);
  if (found.status === "failed") return failedResult(blank, found.error);

  const text =
    found.rows.length === 0
      ? `no revisions touch ${path}`
      : tableOf(
          found.rows.map((row, index) => ({
            "#": String(index + 1 + (params.offset ?? 0)),
            hash: row.hash,
            change: row.change,
            author: row.author,
            date: row.date,
            subject: row.subject,
          })),
        );

  return toolResult(text, {
    ...blank,
    status: found.status,
    revision_count: found.rows.length,
    rows: found.rows,
    error: "",
  });
}

export const vcsFileHistoryTool: PluginTool<
  typeof Parameters,
  VcsFileHistoryDetails
> = {
  name: VCS_FILE_HISTORY_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "history",
  label: "VCS file history",
  description:
    "Lists the revisions that changed a file, newest first. Each row gives the commit hash, " +
    "the change id, the author, the date, and the first line of the description. `path` is a " +
    "file path, or a revision that is read as its own history. Read-only: the repository is " +
    "not changed.",
  promptSnippet: "List the revisions that changed a file",
  promptGuidelines: [
    "Use vcs-file-history before vcs-file-history-show: it returns the revisions to read.",
    "No revisions for a path is not an error. The file may be new, or the path may be spelled differently.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsFileHistory(params);
  },
};
