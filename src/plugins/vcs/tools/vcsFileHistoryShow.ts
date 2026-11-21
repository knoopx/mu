import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_FILE_HISTORY_SHOW_TOOL } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  type VcsBlank,
} from "../lib/answer";
import { jjRoot, resolveIds, runFileShow } from "../lib/ops";
import { blocks, toolResult } from "../../core/lib/agent/toolText";
import type { VcsFileShowDetails, VcsFileShowParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  path: Type.String({
    description: "File path (absolute, or relative to the working directory).",
  }),
  hash: Type.String({
    description:
      "The revision to read at — a change id, a commit hash, a bookmark, or a revision expression (e.g. from `vcs-file-history`).",
  }),
});

async function executeVcsFileHistoryShow(
  params: VcsFileShowParams,
): Promise<AgentToolResult<VcsFileShowDetails>> {
  const path = params.path.trim();
  const hash = params.hash.trim();

  const blank: VcsBlank<VcsFileShowDetails> = {
    hash,
    change: "",
    path,
    lines: 0,
    content: "",
  };

  if (path.length === 0 || hash.length === 0)
    return missingResult(blank, path.length === 0 ? "path" : "hash");

  if (jjRoot() === null) return noRepoResult(blank);

  const ids = await resolveIds(hash);
  const found = await runFileShow(path, hash);

  const read: VcsBlank<VcsFileShowDetails> = {
    ...blank,
    hash: ids.git.length > 0 ? ids.git : hash,
    change: ids.change,
  };

  if (found.status === "failed") return failedResult(read, found.error);

  const details: VcsFileShowDetails = {
    ...read,
    hash: ids.git,
    status: found.status,
    lines: found.lines,
    content: found.body,
    error: "",
  };

  const text = blocks("", found.body);

  return toolResult(text, details);
}

export const vcsFileHistoryShowTool: PluginTool<
  typeof Parameters,
  VcsFileShowDetails
> = {
  name: VCS_FILE_HISTORY_SHOW_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "description",
  label: "VCS file at revision",
  description:
    "Shows a file as one revision had it. The result names the revision it read, gives the " +
    "path, the status and the line count, and then the file's content. A file that is not text " +
    "is reported as `binary` and its content is left out. Read-only: the repository is not " +
    "changed.",
  promptSnippet: "Read a file as it was at a given revision",
  promptGuidelines: [
    "Use vcs-file-history-show to read an old version of a file. Do not run repository commands in bash.",
    "Take the revision from vcs-file-history, so it is one the repository has.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsFileHistoryShow(params);
  },
};
