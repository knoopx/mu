import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { VCS_NEW_TOOL, VCS_TOOL_LABELS, VCS_TOOLSET } from "../constants";
import {
  failedResult,
  missingResult,
  noRepoResult,
  unresolvedResult,
  type VcsBlank,
} from "../lib/answer";
import { firstLine } from "../../../utils/truncate";
import {
  isEmptyChange,
  jjRoot,
  resolveDescription,
  resolveIds,
  resolveParents,
  runDescribe,
  runNewChange,
} from "../lib/ops";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type {
  RevisionIds,
  VcsNewDetails,
  VcsNewParams,
  VcsNewOutcome,
} from "../types";

const Parameters = Type.Object({
  message: Type.String({
    description:
      "What the new change is for, written before the work. It is the change's description from the start; rewrite it from the finished diff with vcs-describe.",
  }),
  parent: Type.Optional(
    Type.String({
      description:
        "The revision the new change stands on — a change id, a commit hash, a bookmark, or a revision expression (for example `@-`). Defaults to the working copy.",
    }),
  ),
  insertAfter: Type.Optional(
    Type.String({
      description:
        "Open the change between this revision and its children instead of on top of it, rebasing the children onto the new change.",
    }),
  ),
});

const baseOf = (params: VcsNewParams): VcsBlank<VcsNewDetails> => ({
  parent: params.parent?.trim() ?? "",
  insert_after: params.insertAfter?.trim() ?? "",
  parent_change: "",
  parent_git: "",
  commit: "",
  change: "",
  previous_commit: "",
  previous_change: "",
  message: "",
  parent_empty: false,
  outcome: "created",
});

// Under either of these spellings the parent is the change the working copy stands on.
const STANDS_HERE = new Set(["", "@"]);

const rowOf = (
  ids: RevisionIds,
  description: string,
  status: string,
): Record<string, string> => ({
  commit: ids.git,
  change: ids.change,
  message: firstLine(description),
  status,
});

const answered = (
  text: string,
  details: VcsNewDetails,
): AgentToolResult<VcsNewDetails> => toolResult(text, details);

async function reportLanded(
  base: VcsBlank<VcsNewDetails>,
  at: RevisionIds,
  outcome: VcsNewOutcome,
): Promise<AgentToolResult<VcsNewDetails>> {
  const now = await resolveIds("@");
  if (now.change.length === 0)
    return failedResult(
      {
        ...base,
        previous_commit: at.git,
        previous_change: at.change,
        outcome,
      },
      "post-state verification failed: the working copy could not be resolved after the write",
    );

  const parents = await resolveParents(now.change);
  const soleParent = parents.change.includes(",") ? "" : parents.change;
  const parentEmpty =
    soleParent.length > 0 && (await isEmptyChange(soleParent));
  const message = await resolveDescription(now.change);

  const details: VcsNewDetails = {
    ...base,
    parent_change: parents.change,
    parent_git: parents.git,
    commit: now.git,
    change: now.change,
    previous_commit: at.git,
    previous_change: at.change,
    message,
    parent_empty: parentEmpty,
    outcome,
    status: "ok",
    error: "",
  };

  const text = blocks(
    tableOf([rowOf(now, message, "ok")]),
    outcome === "created"
      ? `working copy @: ${at.change} → ${now.change}`
      : `${at.change} was already an empty change: it took the description, and no change was opened above it`,
    outcome === "created" && parents.change.length > 0 && !parentEmpty
      ? `the change below (${parents.change}) already holds work of its own: it is the parent, and your work goes to ${now.change}`
      : "",
    outcome === "created" && parentEmpty
      ? `the change below (${parents.change}) holds no work: an empty change left in the line is litter, and abandoning it is the human's call`
      : "",
  );

  return answered(text, details);
}

function reportAlreadyOpen(
  base: VcsBlank<VcsNewDetails>,
  at: RevisionIds,
  openMessage: string,
): AgentToolResult<VcsNewDetails> {
  const text = blocks(
    tableOf([rowOf(at, openMessage, "empty")]),
    `the working copy ${at.change} is already an open empty change, described "${firstLine(openMessage)}"`,
    "work you start now belongs in it: nothing was written. Name a parent to open a change somewhere else.",
  );

  return answered(text, {
    ...base,
    commit: at.git,
    change: at.change,
    previous_commit: at.git,
    previous_change: at.change,
    message: openMessage,
    parent_empty: true,
    outcome: "already-open",
    status: "empty",
    error: "",
  });
}

async function executeVcsNew(
  params: VcsNewParams,
): Promise<AgentToolResult<VcsNewDetails>> {
  const base = baseOf(params);
  const { message } = params;
  const { parent, insert_after: insertAfter } = base;

  if (message.trim().length === 0) return missingResult(base, "message");
  if (jjRoot() === null) return noRepoResult(base);

  const at = await resolveIds("@");
  if (at.change.length === 0) return unresolvedResult(base, "@");

  if (parent.length > 0 && (await resolveIds(parent)).change.length === 0)
    return unresolvedResult(base, parent);

  const opensHere = insertAfter.length === 0 && STANDS_HERE.has(parent);
  const workingCopyIsEmpty = await isEmptyChange(at.change);

  if (opensHere && workingCopyIsEmpty) {
    const openMessage = await resolveDescription(at.change);
    if (openMessage.length > 0) return reportAlreadyOpen(base, at, openMessage);

    const adopt = await runDescribe(at.change, message);
    if (adopt.error.length > 0)
      return failedResult(
        {
          ...base,
          previous_commit: at.git,
          previous_change: at.change,
          parent_empty: true,
          outcome: "described",
        },
        adopt.error,
      );

    return reportLanded(base, at, "described");
  }

  const write = await runNewChange({ parent, insertAfter, message });
  if (write.error.length > 0)
    return failedResult(
      {
        ...base,
        previous_commit: at.git,
        previous_change: at.change,
        parent_empty: workingCopyIsEmpty,
      },
      write.error,
    );

  return reportLanded(base, at, "created");
}

export const vcsNewTool: PluginTool<typeof Parameters, VcsNewDetails> = {
  name: VCS_NEW_TOOL,
  toolsets: [VCS_TOOLSET],
  icon: "add-circle",
  label: VCS_TOOL_LABELS[VCS_NEW_TOOL],
  description:
    "Opens a new, empty change carrying `message` and moves the working copy onto it, so the " +
    "work that follows lands on its own change. The result reports the new change's change id " +
    "and commit hash, the change it stands on, the working copy it left, and the description " +
    "that landed. When the working copy is already an empty change with no description, that " +
    "change takes the description instead of a second empty change being opened above it; when " +
    "it is already described, nothing is written and the answer reports the open change. " +
    "Requires a jj repository; no network.",
  promptSnippet: "Open a new change for the work you are about to do",
  promptGuidelines: [
    "Open a change before starting a distinct piece of work the user asked for: jj files every edit in the working copy, so without this call a session's unrelated work piles into one change.",
    "`message` is required and is the intent, not a report: the change carries it from the start, and vcs-describe rewrites it from the finished diff.",
    "Leave `parent` out to open the change above the working copy. Name a revision only when the user asked for the change somewhere else in the stack, and leave `insertAfter` out unless they asked for a change between a revision and its children.",
    "When the answer reports the working copy as an already open change, start the work there instead of stacking another empty change.",
    "This writes no files and rewrites no work: it adds an empty change and moves the working copy. Never call it to undo or move something that already has content — the human asks for a rewrite.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return executeVcsNew(params);
  },
};
