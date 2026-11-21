import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_HUNK_LIST_TOOL, VCS_TOOL_LABELS } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  unresolvedResult,
  type VcsBlank,
} from "../lib/answer";
import { jjRoot, resolveIds, runHunkList } from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsHunkListDetails, VcsHunkListParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  rev: Type.String({
    description:
      "The revision to list hunks for: a change id, a commit hash, a bookmark, or a revision expression (for example `@` or `@-`).",
  }),
  files: Type.Optional(
    Type.String({
      description:
        'Comma-separated file patterns that limit which files are listed (for example "src/**/*.c").',
    }),
  ),
});

async function executeVcsHunkList(
  params: VcsHunkListParams,
): Promise<AgentToolResult<VcsHunkListDetails>> {
  const rev = params.rev.trim();
  const blank: VcsBlank<VcsHunkListDetails> = {
    rev: "",
    git: "",
    change: "",
    hunk_count: 0,
    rows: [],
  };
  const scope: VcsBlank<VcsHunkListDetails> = { ...blank, rev };

  if (rev.length === 0) return missingResult(blank, "rev");
  if (jjRoot() === null) return noRepoResult(scope);

  const ids = await resolveIds(rev);
  if (ids.git.length === 0) return unresolvedResult(scope, rev);

  const read: VcsBlank<VcsHunkListDetails> = {
    ...scope,
    git: ids.git,
    change: ids.change,
  };

  const found = await runHunkList(rev, params.files);
  if (found.status === "failed") return failedResult(read, found.error);

  if (found.rows.length === 0)
    return toolResult(`no hunks for ${rev}`, {
      ...read,
      status: "empty",
      error: "",
    });

  const text = blocks(
    "",
    tableOf(
      found.rows.map((row) => ({
        file: row.file,
        hunk: row.hunk,
        type: row.type,
        before: row.before,
        after: row.after,
      })),
    ),
  );

  return toolResult(text, {
    ...read,
    status: found.status,
    hunk_count: found.rows.length,
    rows: found.rows,
    error: "",
  });
}

export const vcsHunkListTool: PluginTool<
  typeof Parameters,
  VcsHunkListDetails
> = {
  name: VCS_HUNK_LIST_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "layers",
  label: VCS_TOOL_LABELS[VCS_HUNK_LIST_TOOL],
  description:
    "Lists the hunks of one revision. The result names the revision it read and lists each " +
    "hunk with its file, its hunk id (which vcs-hunk-split takes directly), its type, and its " +
    "position in the file before and after the change. It does not return patch text; use " +
    "vcs-file-diff for that. `files` limits the list to comma-separated patterns. A revision " +
    "with no matching hunks reports `empty`. Read-only: the repository is not changed.",
  promptSnippet: "List a revision's hunks and their ids",
  promptGuidelines: [
    "List hunks before splitting: vcs-hunk-split takes entries as `file=hunk-id`.",
    "A hunk id belongs to the text it was listed from. If the text changes, list again.",
    "Use vcs-hunk-list and vcs-file-diff to read patch structure. Do not run repository commands in bash.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsHunkList(params);
  },
};
