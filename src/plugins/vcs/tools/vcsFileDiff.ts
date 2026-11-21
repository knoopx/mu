import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_FILE_DIFF_TOOL } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  type VcsBlank,
} from "../lib/answer";
import { jjRoot, parentRev, resolveIds, runDiff } from "../lib/ops";
import { blocks, toolResult } from "../../core/lib/agent/toolText";
import type { VcsFileDiffDetails, VcsFileDiffParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  path: Type.String({
    description:
      "File path (absolute, or relative to the working directory), or `*` / empty to diff the whole tree.",
  }),
  from: Type.String({
    description:
      "The revision to diff from: a change id, a commit hash, a bookmark, or a revision expression.",
  }),
  to: Type.Optional(
    Type.String({
      description:
        'The second revision. Omit it, or pass "", to diff against the revision `from` is based on.',
    }),
  ),
});

async function executeVcsFileDiff(
  params: VcsFileDiffParams,
): Promise<AgentToolResult<VcsFileDiffDetails>> {
  const from = params.from.trim();
  const to = (params.to ?? "").trim();
  const path = params.path.trim();

  const blank: VcsBlank<VcsFileDiffDetails> = {
    from,
    to,
    path,
    from_git: "",
    from_change: "",
    to_git: "",
    to_change: "",
    diff_line_count: 0,
    diff: "",
  };

  if (from.length === 0) return missingResult(blank, "from");
  if (jjRoot() === null) return noRepoResult(blank);

  const target = to.length === 0 ? await parentRev(from) : to;
  const [fromIds, toIds] = await Promise.all([
    resolveIds(from),
    target.length === 0
      ? Promise.resolve({ git: "", change: "" })
      : resolveIds(target),
  ]);

  const found = await runDiff(path, from, to);
  const identities: VcsBlank<VcsFileDiffDetails> = {
    ...blank,
    from_git: fromIds.git,
    from_change: fromIds.change,
    to_git: toIds.git,
    to_change: toIds.change,
  };

  if (found.status === "failed") return failedResult(identities, found.error);

  const label = path.length === 0 || path === "*" ? "*" : path;
  const toLabel = to.length === 0 ? "working copy" : to;
  const text =
    found.status === "empty"
      ? `no changes for ${label} between ${from} and ${toLabel}`
      : blocks("", found.body);

  return toolResult(text, {
    ...identities,
    status: found.status,
    diff_line_count: found.lines,
    diff: found.body,
    error: "",
  });
}

export const vcsFileDiffTool: PluginTool<
  typeof Parameters,
  VcsFileDiffDetails
> = {
  name: VCS_FILE_DIFF_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "difference",
  label: "VCS diff",
  description:
    'Shows the patch for one file, or for every file (`path="*"`), between two revisions. ' +
    "`from` and `to` are a change id, a commit hash, a bookmark, or a revision expression. " +
    "If `to` is left out, the patch is taken against the revision `from` is based on. The " +
    "result names both revisions it resolved to, by commit hash and change id, and then " +
    "gives the patch. Read-only: the repository is not changed.",
  promptSnippet:
    "Show the patch for a file, or all files, between two revisions",
  promptGuidelines: [
    "Use vcs-file-diff, vcs-log, and vcs-file-history to read repository state. Do not run repository commands in bash.",
    "Read the patch before writing a description, so the description says what the change does.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsFileDiff(params);
  },
};
