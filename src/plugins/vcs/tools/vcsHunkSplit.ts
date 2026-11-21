import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_HUNK_SPLIT_TOOL, VCS_TOOL_LABELS } from "../constants";
import { unresolvedResult, type VcsBlank } from "../lib/answer";
import { requiredText } from "../lib/params";
import { hunkEntries, hunkSpec, resolveIds, runHunkSplit } from "../lib/ops";
import { reportSplit, splitGuard } from "../lib/splitOutcome";
import type { VcsHunkSplitParams, VcsSplitDetails } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  rev: requiredText(
    "The revision to split: a change id, a commit hash, a bookmark, or a revision expression (for example `@` or `@-`).",
  ),
  hunks: Type.Array(
    requiredText("One `file=hunk-id` entry, for example `src/a.c=hunk-97fb…`."),
    {
      description:
        "Each entry is `file=hunk-id`, with the file path relative to the repository root and the hunk id exactly as vcs-hunk-list reported it. The hunks you list stay in the revision being split.",
    },
  ),
  message: requiredText(
    "Description for the commit that keeps the hunks you listed.",
  ),
  insertAfter: Type.Optional(
    Type.String({
      description:
        "Place the new commit (the hunks you did not list) after this revision: a change id, a commit hash, a bookmark, or a revision expression. If omitted, it is placed on top of the revision being split.",
    }),
  ),
});

const baseOf = (
  params: Partial<VcsHunkSplitParams>,
): VcsBlank<VcsSplitDetails> => ({
  rev: params.rev?.trim() ?? "",
  git: "",
  change: "",
  insert_after: params.insertAfter?.trim() ?? "",
  selected_git: "",
  selected_change: "",
  remaining_git: "",
  remaining_change: "",
});

async function executeVcsHunkSplit(
  params: VcsHunkSplitParams,
): Promise<AgentToolResult<VcsSplitDetails>> {
  const rev = params.rev.trim();
  const message = params.message;
  const insertAfter = (params.insertAfter ?? "").trim();
  const entries = hunkEntries(params.hunks);
  const base = baseOf(params);

  const stopped = splitGuard(
    base,
    rev,
    message,
    entries,
    "no valid hunk entries (each must be file=hunk-id)",
  );
  if (stopped !== null) return stopped;

  const pre = await resolveIds(rev);
  if (pre.git.length === 0) return unresolvedResult(base, rev);

  return reportSplit<VcsSplitDetails>(
    await runHunkSplit(rev, hunkSpec(entries), message),
    { ...base, git: pre.git, change: pre.change },
    insertAfter,
  );
}

export const vcsHunkSplitTool: PluginTool<typeof Parameters, VcsSplitDetails> =
  {
    name: VCS_HUNK_SPLIT_TOOL,
    toolsets: [VCS_TOOLSET],
    icon: "callSplit",
    label: VCS_TOOL_LABELS[VCS_HUNK_SPLIT_TOOL],
    description:
      "Splits one revision into two by hunks, inside a single file. The revision you name " +
      "keeps its id and its position, holds only the hunks you listed, and takes the given " +
      "`message`. The other hunks move to a new commit above it, which keeps the original " +
      "description. `hunks` are `file=hunk-id` entries exactly as vcs-hunk-list returns them. " +
      "`insertAfter` places the new commit after a given revision. The result reports the " +
      "state before the split and both commits after it. An empty `hunks` list fails without " +
      "touching the repository. This call writes to the repository: run it only when the user " +
      "asked for the split.",
    promptSnippet:
      "Split a revision by hunks and move the rest to a new commit",
    promptGuidelines: [
      "Run hunk split only on an explicit request from the user: an instruction from the changes panel, or the user's own words.",
      "List hunks first with vcs-hunk-list. A hunk id from an older listing matches nothing, and the result is `empty-selected`.",
      "Fix a wrong split by editing the files, not by rewriting more commits.",
      "To move whole files, use vcs-file-split instead of naming every hunk of a file.",
    ],

    executionMode: "sequential",
    parameters: Parameters,

    async execute(_toolCallId, params) {
      return executeVcsHunkSplit(params);
    },
  };
