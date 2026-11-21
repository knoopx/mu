import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { MEMORY_FORGET_TOOL, MEMORY_TOOLSET } from "../constants";
import { nameParam, reasonParam, versionParam } from "../lib/params";
import { memoryStore } from "../lib/store";
import { writeResultOf } from "../lib/write";
import type { MemoryFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam("The name of the record to forget."),
  expectedVersion: versionParam,
  reason: reasonParam,
});

export const memoryForgetTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_FORGET_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "delete",
  label: "Forget a memory",
  description:
    "Stops remembering a record that was revoked, corrected, or turned out to be wrong. Name the" +
    "version the read answered with, and say why it no longer applies. This is the call for a record" +
    "that misleads, because a wrong record is worse than no record and nothing is coming to check" +
    "it. `memory-update` is the call when the record is only out of date. The record leaves the" +
    "index and every search, and its history stays readable with `memory-history`.",
  promptSnippet:
    "Forget a record that is wrong or revoked, and name its version and why",
  promptGuidelines: [
    "Forget a record that is wrong, and update one that is only stale. These are different calls.",
    "The version is the one `memory-get` printed. A mismatch is refused, and is not guessed at.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const asked = params.name.trim();
    const outcome = memoryStore.forget(
      asked,
      params.expectedVersion,
      params.reason,
    );

    return writeResultOf(outcome, "forget", "all", () => "", { query: asked });
  },
};
