import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { SHORT_GRAPH_ID, VCS_OPLOG_TOOL } from "../constants";
import { failedResult, noRepoResult, type VcsBlank } from "../lib/answer";
import { limitParam, offsetParam, oldestFirstParam } from "../lib/params";
import { jjRoot, runOplog } from "../lib/ops";
import {
  blocks,
  clipText,
  tableOf,
  toolResult,
} from "../../core/lib/agent/toolText";
import type { VcsOplogDetails, VcsOplogParams } from "../types";
import { VCS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  limit: limitParam("operations"),
  offset: offsetParam("operations"),
  oldest_first: oldestFirstParam(),
});

const OPLOG_DESC_CHARS = 120;

async function executeVcsOplog(
  params: VcsOplogParams,
): Promise<AgentToolResult<VcsOplogDetails>> {
  const blank: VcsBlank<VcsOplogDetails> = { op_count: 0, rows: [] };

  if (jjRoot() === null) return noRepoResult(blank);

  const found = await runOplog(
    params.limit,
    params.offset,
    params.oldest_first,
  );

  if (found.status === "failed") return failedResult(blank, found.error);

  const rows = found.rows.map((row) => ({
    ...row,
    op: clipText(row.op, SHORT_GRAPH_ID),
    description: clipText(row.description, OPLOG_DESC_CHARS),
  }));

  const text =
    rows.length === 0
      ? "no operations in the op log"
      : blocks(
          "",
          tableOf(
            rows.map((row) => ({
              op: row.op,
              time: row.time,
              description: row.description,
            })),
          ),
        );

  return toolResult(text, {
    ...blank,
    status: found.status,
    op_count: rows.length,
    rows,
    error: "",
  });
}

export const vcsOplogTool: PluginTool<typeof Parameters, VcsOplogDetails> = {
  name: VCS_OPLOG_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "changeHistory",
  label: "VCS operation log",
  description:
    "Lists the repository's operation history: each entry gives the operation id, its start " +
    "and end times, and what it did, newest first. Use it to find out what happened to the " +
    "repository, including work that was later moved or abandoned. Read-only: nothing is " +
    "restored.",
  promptSnippet: "List the repository's operation history",
  promptGuidelines: [
    "Use vcs-oplog to find out what happened to the repository. Do not run repository commands in bash.",
    "Restoring an operation changes the repository and needs an explicit request from the user. This call only reports.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsOplog(params);
  },
};
