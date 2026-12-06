import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { Command } from "../../core/lib/plugin/manifest";
import { VCS_FILE_SPLIT_TOOL, VCS_COMMAND_LABELS } from "../constants";
import { unresolvedResult, type VcsBlank } from "../lib/answer";
import { requiredText } from "../lib/params";
import { relativeToRoot, resolveIds, runFileSplit } from "../lib/ops";
import { reportSplit, splitGuard } from "../lib/splitOutcome";
import type { VcsFileSplitDetails, VcsFileSplitParams } from "../types";

const Parameters = Type.Object({
  rev: requiredText(
    "The revision to split: a change id, a commit hash, a bookmark, or a revision expression (for example `@` or `@-`).",
  ),
  files: Type.Array(
    requiredText("A file path, or a pattern over file paths."),
    {
      description:
        "The files to move out. These files form the first (lower) commit, which is described by `message`. The rest stay in the commit above.",
    },
  ),
  message: requiredText(
    "Description for the commit that contains the named files.",
  ),
  insertAfter: Type.Optional(
    Type.String({
      description:
        "Place the remaining commit (the files you did not name) after this revision: a change id, a commit hash, a bookmark, or a revision expression. If omitted, it stays on top of the revision being split.",
    }),
  ),
});

const baseOf = (
  params: Partial<VcsFileSplitParams>,
  files: string,
): VcsBlank<VcsFileSplitDetails> => ({
  rev: params.rev?.trim() ?? "",
  git: "",
  change: "",
  files,
  insert_after: params.insertAfter?.trim() ?? "",
  selected_git: "",
  selected_change: "",
  remaining_git: "",
  remaining_change: "",
});

async function executeVcsFileSplit(
  params: VcsFileSplitParams,
): Promise<AgentToolResult<VcsFileSplitDetails>> {
  const rev = params.rev.trim();
  const message = params.message;
  const insertAfter = (params.insertAfter ?? "").trim();

  const files = params.files
    .map((file) => relativeToRoot(file.trim()))
    .filter((file) => file.length > 0);
  const filesLabel = files.join(", ");
  const base = baseOf(params, filesLabel);

  const stopped = splitGuard(
    base,
    rev,
    message,
    files,
    "no valid file entries (each must be a non-empty file path or fileset)",
  );
  if (stopped !== null) return stopped;

  const pre = await resolveIds(rev);
  if (pre.git.length === 0) return unresolvedResult(base, rev);

  return reportSplit<VcsFileSplitDetails>(
    await runFileSplit(rev, files, message),
    { ...base, git: pre.git, change: pre.change },
    insertAfter,
    { files: filesLabel },
  );
}

export const vcsFileSplitCommand: Command<
  typeof Parameters,
  VcsFileSplitDetails
> = {
  name: VCS_FILE_SPLIT_TOOL,
  icon: "verticalSplit",
  label: VCS_COMMAND_LABELS[VCS_FILE_SPLIT_TOOL],
  description:
    "Splits one revision into two by file. The files named in `files` become the first " +
    "(lower) commit, described by `message`. The remaining files become a second (upper) " +
    "commit that keeps the original description. `insertAfter` places the second commit after " +
    "a given revision instead of on top of the one being split. The result reports the state " +
    "before the split and both commits after it, by commit hash and change id. If the file " +
    "list matches nothing, the result is `empty-selected`, and that answer comes after the split " +
    "has already run: the revision is left split with an empty first commit. " +
    "This call writes to the repository: run it only when the user asked for the split.",
  promptSnippet: "Split a revision and put the named files in the lower commit",
  promptGuidelines: [
    "Run file split only on an explicit request from the user: an instruction from the changes panel, or the user's own words.",
    'Read the patch first with vcs-file-diff --path "*" --from <rev>. The files you name must be files the revision changes, or the result is `empty-selected`.',
    "Fix a wrong split by editing the files, not by rewriting more commits.",
    "To move part of one file, list hunks with vcs-hunk-list and split with vcs-hunk-split.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsFileSplit(params);
  },
};
