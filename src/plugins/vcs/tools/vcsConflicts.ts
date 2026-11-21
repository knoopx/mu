import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_CONFLICTS_TOOL } from "../constants";
import { failedResult, noRepoResult, type VcsBlank } from "../lib/answer";
import { jjRoot, runConflicts } from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsConflictsDetails, VcsConflictsParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  rev: Type.Optional(
    Type.String({
      description:
        "What to search — a change id, a commit hash, a bookmark, or a revision expression (e.g. `@`, `@-`). Empty reads the working copy only.",
    }),
  ),
});

async function executeVcsConflicts(
  params: VcsConflictsParams,
): Promise<AgentToolResult<VcsConflictsDetails>> {
  const rev = (params.rev ?? "").trim();

  const blank: VcsBlank<VcsConflictsDetails> = {
    rev,
    conflict_count: 0,
    file_count: 0,
    rows: [],
  };

  if (jjRoot() === null) return noRepoResult(blank);

  const found = await runConflicts(rev);

  if (found.status === "failed") return failedResult(blank, found.error);

  const text =
    found.status === "none"
      ? "no conflicts found"
      : blocks(
          "",
          tableOf(
            found.rows.map((row) => ({
              change: row.change,
              commit: row.commit,
              path: row.path,
              sides: row.sides,
              status: row.working_copy ? "working-copy" : "commit",
            })),
          ),
          found.note,
        );

  return toolResult(text, {
    ...blank,
    status: found.status,
    conflict_count: found.revisions,
    file_count: found.rows.length,
    rows: found.rows,
    error: "",
  });
}

export const vcsConflictsTool: PluginTool<
  typeof Parameters,
  VcsConflictsDetails
> = {
  name: VCS_CONFLICTS_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "merge",
  label: "VCS conflicts",
  description:
    "Reports the unresolved conflicts in the repository. It lists the revisions that have " +
    "conflicts and, for each, the conflicted files: the change, the commit, the path, the " +
    "number of sides, and whether the file is in the working copy. With no scope it checks " +
    "the working copy only. A repository with no conflicts reports none. Read-only: nothing " +
    "is resolved.",
  promptSnippet: "List the revisions and files that have conflicts",
  promptGuidelines: [
    "Check vcs-conflicts before writing a description or splitting a change: a conflict is part of the state a description should account for.",
    "`sides` gives the number of sides of each conflict. An empty `sides` means the file is conflicted and the side count is unknown.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsConflicts(params);
  },
};
