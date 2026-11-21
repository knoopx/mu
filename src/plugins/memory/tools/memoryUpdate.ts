import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { definedFields } from "../../core/lib/agent/toolParams";
import { MEMORY_TOOLSET, MEMORY_UPDATE_TOOL } from "../constants";
import { recordTextOf } from "../lib/answer";
import {
  attributesParam,
  detailsParam,
  kindParam,
  linksParam,
  nameParam,
  reasonParam,
  summaryParam,
  tagsParam,
  writeFieldsOf,
  versionParam,
} from "../lib/params";
import { memoryStore } from "../lib/store";
import { writeResultOf } from "../lib/write";
import type { MemoryFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam("The name of the record to change."),
  expectedVersion: versionParam,
  summary: Type.Optional(summaryParam),
  details: Type.Optional(detailsParam),
  kind: kindParam("Change what kind of thing this is."),
  tags: tagsParam,
  attributes: attributesParam,
  links: linksParam,
  importance: Type.Optional(
    Type.Number({ minimum: 0, maximum: 100, description: "0-100." }),
  ),
  reason: reasonParam,
});

export const memoryUpdateTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_UPDATE_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "edit-note",
  label: "Change a memory",
  description:
    "Changes a stored record: its summary, its details, kind, tags, labelled facts, links and" +
    "importance. Name the version the read answered with. A mismatch is refused, and the" +
    "answer carries the record as it now stands, so re-read and re-apply. Fields you leave out stay" +
    "as they are.",
  promptSnippet:
    "Change a record you have read, and name the version it reported",
  promptGuidelines: [
    "Update rather than contradict. When a record already half covers the topic, change it and say why it changed.",
    "`expectedVersion` is the version `memory-get` or the last write printed. Never guess it.",
    "Say what changed and why in `reason`. That sentence is what a later thread reads to decide whether the record still holds.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const asked = params.name.trim();
    const outcome = memoryStore.update({
      name: asked,
      ...definedFields({
        expectedVersion: params.expectedVersion,
        summary: params.summary,
      }),
      ...writeFieldsOf(params),
      reason: params.reason,
      sessionId: memoryStore.sessionId,
    });

    return writeResultOf(
      outcome,
      "update",
      "all",
      (refused) => {
        if (refused.status !== "conflict") return "";
        return `\n\nThe record as it stands now:\n${
          refused.concept === null ? "" : recordTextOf(refused.concept)
        }\n\nRe-read it with \`memory-get\` and apply your change to that version.`;
      },
      { query: asked },
    );
  },
};
