import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_DESCRIBE_TOOL } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  type VcsBlank,
} from "../lib/answer";
import { firstLine } from "../../../utils/truncate";
import {
  jjRoot,
  resolveDescription,
  resolveIds,
  runDescribe,
} from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type { VcsDescribeDetails, VcsDescribeParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  hash: Type.String({
    description:
      "The revision — a change id, a commit hash, a bookmark, or a revision expression.",
  }),
  message: Type.String({
    description: "The new description message (may be multiline).",
  }),
});

async function executeVcsDescribe(
  params: VcsDescribeParams,
): Promise<AgentToolResult<VcsDescribeDetails>> {
  const hash = params.hash.trim();
  const message = params.message;

  const blank: VcsBlank<VcsDescribeDetails> = {
    commit: "",
    change: "",
    previous_commit: "",
    previous_change: "",
    message: "",
  };

  if (hash.length === 0) return missingResult(blank, "hash");
  if (message.trim().length === 0) return missingResult(blank, "message");

  const root = jjRoot();
  if (root === null) return noRepoResult(blank);

  const previous = await resolveIds(hash);
  if (previous.change.length === 0)
    return failedResult(blank, `cannot resolve revision ${hash} in ${root}`);

  const write = await runDescribe(hash, message);
  if (write.error.length > 0)
    return failedResult(
      {
        ...blank,
        previous_commit: previous.git,
        previous_change: previous.change,
      },
      write.error,
    );

  const post = await resolveIds(hash);
  const identities =
    post.git.length > 0 ? post : await resolveIds(previous.change);

  const landedMessage = await resolveDescription(
    identities.change.length > 0 ? identities.change : hash,
  );

  const details: VcsDescribeDetails = {
    ...blank,
    commit: identities.git,
    change: identities.change,
    previous_commit: previous.git,
    previous_change: previous.change,
    message: landedMessage,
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
    details.change !== details.previous_change
      ? `working copy rewritten: ${details.previous_change} → ${details.change}`
      : "",
  );

  return toolResult(text, details);
}

export const vcsDescribeTool: PluginTool<
  typeof Parameters,
  VcsDescribeDetails
> = {
  name: VCS_DESCRIBE_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "article",
  label: "VCS describe",
  description:
    "Sets the description of a revision and reports the result: the commit hash, the change " +
    "id, the full message that was set, and the ids from before the write. Rewriting the " +
    "working copy creates a new change id, so both are reported. This call writes to the " +
    "repository: run it only when the user asked for this description. Never run it " +
    "speculatively, and never to undo a change.",
  promptSnippet: "Set the description of a revision",
  promptGuidelines: [
    "Read the diff first, so the description says what the change does.",
    "Run describe only on an explicit request: an instruction from the changes panel, or the user's own words.",
    "It is not a way to undo a change. To undo, edit the files back.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsDescribe(params);
  },
};
