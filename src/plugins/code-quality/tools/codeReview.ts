import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { CODE_REVIEW_TOOL, DEFAULT_FINDING_LIMIT } from "../constants";
import { inspectDiff } from "../lib/review";
import {
  blocks,
  counted,
  missing,
  scopeLabel,
  tableOf,
  toolResult,
} from "../../core/lib/agent/toolText";
import { answerUnlessOk } from "../lib/answer";
import { limitParam } from "../lib/params";
import type { CodeReviewDetails, CodeReviewParams } from "../types";
import { JAVASCRIPT_TOOLSET } from "../constants";

const Parameters = Type.Object({
  target: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "What to review — a commit, a ref, or a range (e.g. `HEAD~1`, `main..feature`, `abc123`).",
  }),
  repo: Type.Optional(
    Type.String({
      description:
        "Repository path to review in (default: the working directory).",
    }),
  ),
  min_risk: Type.Optional(
    Type.Union(
      [
        Type.Literal("any"),
        Type.Literal("low"),
        Type.Literal("medium"),
        Type.Literal("high"),
        Type.Literal("critical"),
      ],
      {
        description:
          "Drop rows below this risk level (`any` keeps every row, the default).",
      },
    ),
  ),
  limit: limitParam("entities to return, riskiest first"),
});

const blankOf = (
  params: CodeReviewParams,
  error: string,
): CodeReviewDetails => ({
  analyzer: "inspect",
  target: (params.target ?? "").trim(),
  repo: params.repo ?? "",
  status: "failed",
  entities_changed: 0,
  risk_counts: [],
  change_counts: [],
  groups: 0,
  entities_in_graph: 0,
  rows: [],
  omitted: 0,
  elapsed_ms: 0,
  error,
});

async function executeCodeReview(
  params: CodeReviewParams,
): Promise<AgentToolResult<CodeReviewDetails>> {
  const target = (params.target ?? "").trim();
  if (target === "")
    return toolResult(missing("target"), blankOf(params, missing("target")));

  const details = await inspectDiff(
    target,
    params.repo,
    params.min_risk,
    params.limit ?? DEFAULT_FINDING_LIMIT,
  );

  const risks = details.risk_counts
    .map((entry) => `${String(entry.count)} ${entry.kind}`)
    .join(", ");

  const head = "";

  const nothing = answerUnlessOk(
    head,
    details,
    `no entities changed in ${details.target}`,
  );
  if (nothing !== null) return nothing;

  return toolResult(
    blocks(
      head,
      tableOf(
        details.rows.map((row) => ({
          risk: row.risk,
          type: row.type,
          entity: row.entity,
          file: row.file,
          at: row.at,
          score: row.score.toFixed(2),
          blast: row.blast,
          change: row.change,
          public_api: row.public_api ? "yes" : "",
        })),
      ),
      `${counted(
        details.entities_changed,
        "entity",
      )} changed${risks === "" ? "" : ` — ${risks}`}; the graph holds ${String(
        details.entities_in_graph,
      )} entities.`,
    ),
    details,
  );
}

export const codeReviewTool: PluginTool<typeof Parameters, CodeReviewDetails> =
  {
    name: CODE_REVIEW_TOOL,
    toolsets: [JAVASCRIPT_TOOLSET],
    icon: "rateReview",
    label: "Change review",
    description:
      "Reviews a commit or a range and answers with one row per thing it changes: how risky " +
      "it is, what kind of thing it is and its name, the file and line range, the risk score, " +
      "how far the change reaches, whether it is public API, and how it changed (added, " +
      "modified, deleted) — riskiest first. `min_risk` drops the quiet rows; the risk mix of " +
      "the whole change is stated even when the rows are bounded. Read-only.",
    promptSnippet:
      "Score what a commit changes — risk, how far it reaches, what moved",
    promptGuidelines: [
      "Read a change's reach with code-review before merging or refactoring on top of it — never reach for a shell command instead of it.",
      "Name the ref you mean (`HEAD~1`, `main..feature`); a range is one call, not two.",
      "A critical row is where to look first, not what to revert: check its dependents before touching it.",
    ],

    executionMode: "parallel",
    parameters: Parameters,

    async execute(_toolCallId, params) {
      return executeCodeReview(params);
    },
  };
