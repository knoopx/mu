import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_SQUASH_TOOL, VCS_TOOL_LABELS, VCS_TOOLSET } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  unresolvedResult,
  type VcsBlank,
} from "../lib/answer";
import { requiredText } from "../lib/params";
import { firstLine } from "../../../utils/truncate";
import {
  isConflicted,
  jjRoot,
  resolveDescription,
  resolveIds,
  runSquash,
} from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsSquashDetails, VcsSquashParams } from "../types";

const Parameters = Type.Object({
  from: requiredText(
    "The revision to fold away: a change id, a commit hash, a bookmark, or a revision expression (for example `@` or `@-`). Its changes move into `into`, and it stops existing.",
  ),
  into: requiredText(
    "The revision that receives them. It keeps its own change id, keeps any bookmark standing on it, and takes a bookmark the folded revision carried. The ids in the result are this revision's, rewritten.",
  ),
  message: requiredText(
    "The description for the merged revision. It replaces what both revisions said before.",
  ),
});

const baseOf = (params: VcsSquashParams): VcsBlank<VcsSquashDetails> => ({
  from: params.from.trim(),
  into: params.into.trim(),
  source_commit: "",
  source_change: "",
  commit: "",
  change: "",
  previous_commit: "",
  previous_change: "",
  message: "",
  conflicts: false,
});

async function executeVcsSquash(
  params: VcsSquashParams,
): Promise<AgentToolResult<VcsSquashDetails>> {
  const from = params.from.trim();
  const into = params.into.trim();
  const message = params.message;
  const base = baseOf(params);

  if (from.length === 0) return missingResult(base, "from");
  if (into.length === 0) return missingResult(base, "into");
  if (message.trim().length === 0) return missingResult(base, "message");

  const root = jjRoot();
  if (root === null) return noRepoResult(base);

  const [source, target] = await Promise.all([
    resolveIds(from),
    resolveIds(into),
  ]);
  if (source.change.length === 0) return unresolvedResult(base, from);
  if (target.change.length === 0) return unresolvedResult(base, into);
  if (source.change === target.change)
    return failedResult(
      { ...base, source_change: source.change, previous_change: target.change },
      `both revisions are the change ${source.change}: a revision cannot be folded into itself`,
    );

  const both = {
    source_commit: source.git,
    source_change: source.change,
    previous_commit: target.git,
    previous_change: target.change,
  };

  const write = await runSquash(from, into, message);
  if (write.error.length > 0)
    return failedResult({ ...base, ...both }, write.error);

  const merged = await resolveIds(target.change);
  if (merged.git.length === 0)
    return failedResult(
      { ...base, ...both },
      `post-state verification failed: could not re-resolve the merged change ${target.change} after the squash`,
    );

  const landedMessage = await resolveDescription(target.change);
  const conflicts = await isConflicted(target.change);

  const details: VcsSquashDetails = {
    ...base,
    ...both,
    commit: merged.git,
    change: merged.change,
    message: landedMessage,
    conflicts,
    status: "ok",
    error: "",
  };

  const text = blocks(
    tableOf([
      {
        commit: details.commit,
        change: details.change,
        message: firstLine(landedMessage),
        status: "ok",
      },
    ]),
    `${source.change} was folded into ${target.change} and abandoned`,
    conflicts
      ? "the merged change is conflicted: vcs-conflicts lists the files"
      : "",
  );

  return toolResult(text, details);
}

export const vcsSquashTool: PluginTool<typeof Parameters, VcsSquashDetails> = {
  name: VCS_SQUASH_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "joinFull",
  label: VCS_TOOL_LABELS[VCS_SQUASH_TOOL],
  description:
    "Folds one revision into another: the changes of `from` move into `into`, `from` is " +
    "abandoned, and the merged revision takes `message` as its description. The result reports " +
    "the merged revision's commit hash and change id, the ids of both revisions from before the " +
    "write, the description that landed, and whether the fold left the merged revision " +
    "conflicted. A bookmark on the revision that is folded away moves to the revision that " +
    "received the changes. The two revisions are usually next to each other; a fold that crosses " +
    "other revisions can conflict, and the result says so. This call writes to the repository: run it " +
    "only when the user asked for this fold. Never run it speculatively, and never to undo a " +
    "change.",
  promptSnippet: "Fold one revision into another and describe the result",
  promptGuidelines: [
    'Read both revisions first, with vcs-log and vcs-file-diff(path="*"), so the new description says what the merged change does.',
    "Name the revision that keeps its id as `into`: it keeps its bookmarks, takes any bookmark the folded revision carried, and the revision named `from` is abandoned.",
    "Check where a bookmark stands before folding: a fold that abandons a named revision moves that name, it does not drop it.",
    "Run squash only on an explicit request from the user: their own words, or the change stack panel.",
    "It is not a way to undo a change. To undo, edit the files back.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsSquash(params);
  },
};
