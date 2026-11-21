import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { MEMORY_ADD_TOOL, MEMORY_TOOLSET } from "../constants";
import {
  attributesParam,
  detailsParam,
  kindParam,
  linksParam,
  nameParam,
  reasonParam,
  scopeOfWrite,
  summaryParam,
  tagsParam,
  writeFieldsOf,
  writeScopeParam,
} from "../lib/params";
import { memoryStore } from "../lib/store";
import { writeResultOf } from "../lib/write";
import type { MemoryFigure } from "../types";

const Parameters = Type.Object({
  scope: writeScopeParam,
  name: nameParam(
    "The name, and the record's only handle: 1-80 lowercase letters, digits, dots, underscores or hyphens (`key-rotation`). One name holds one record in the whole store, so a name already taken means update that record.",
  ),
  summary: summaryParam,
  details: detailsParam,
  kind: kindParam("What kind of thing this is."),
  tags: tagsParam,
  attributes: attributesParam,
  links: linksParam,
  importance: Type.Optional(
    Type.Number({
      minimum: 0,
      maximum: 100,
      description: "0-100, and what orders the index. Default 50.",
    }),
  ),
  reason: reasonParam,
});

export const memoryAddTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_ADD_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "add",
  label: "Remember",
  description:
    "Stores a record that will help a later thread and is costly or error-prone to find again:" +
    "a command that works here, a convention, a decision and its reason, a verified quirk, or who" +
    "owns what. Search first, because an update is better than a second record that half agrees." +
    "`project` is the default and is this folder's memory. `global` must be named, and is for" +
    "knowledge that holds across repositories. Every write states a reason. The store refuses text" +
    "that looks like a secret or an instruction, because a record is read back by a future" +
    "conversation with nobody standing beside it.",
  promptSnippet:
    "Remember a durable fact, convention, decision or procedure. Project scope is the default, and a reason is required.",
  promptGuidelines: [
    "Save what is durable and costly to find again. Do not save task status, transient errors, raw logs, large code, or policy already written in AGENTS.md.",
    "Search by the name you plan to use before you add. Update the record that exists, rather than storing a second one that contradicts it.",
    "Use project scope when the scope is unclear. Global scope has to be named, and is for knowledge that holds across repositories.",
    "Never store a secret, a token or a private key. The store refuses shapes it recognises, and that is a guardrail rather than a guarantee.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const scope = scopeOfWrite(params.scope);
    const outcome = memoryStore.add({
      scope,
      name: params.name,
      summary: params.summary,
      ...writeFieldsOf(params),
      reason: params.reason,
      sessionId: memoryStore.sessionId,
    });

    return writeResultOf(
      outcome,
      "add",
      scope === "global" ? "global" : "all",
      (refused) =>
        refused.status === "conflict"
          ? "\nRead it with `memory-get`, then `memory-update` it with the version it reports."
          : "",
    );
  },
};
