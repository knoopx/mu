import type {
  ExtensionAPI,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import { TOOLSET_LIST_LABEL, TOOLSET_LIST_TOOL } from "../constants";
import type { ToolsetRecord, ToolsetSource } from "../types";
import { listAnswerOf } from "./answer";
import { indexLineOf, listOf } from "./list";

export function toolsetSourceOf(
  pi: ExtensionAPI,
  catalog: () => readonly ToolsetRecord[],
): ToolsetSource {
  return {
    toolsets: () => [...catalog()],
    active: () => pi.getActiveTools(),
  };
}

const LIST_DESCRIPTION =
  "Lists the toolsets this build declares: each with its one-line summary, its size, " +
  "and the name and one-line description of every tool inside it, grouped by toolset. " +
  "It takes no argument — the whole index is the answer. A tool that names a toolset is " +
  "deferred: its schema and guidelines are not in the request, and the model is not shown " +
  "it, but it is registered and callable from a codemode script. A tool naming no " +
  "toolset is core and always loaded.";

export const toolsetsExtension =
  (catalog: () => readonly ToolsetRecord[]): ExtensionFactory =>
  (pi) => {
    const source = toolsetSourceOf(pi, catalog);

    pi.registerTool({
      name: TOOLSET_LIST_TOOL,
      label: TOOLSET_LIST_LABEL,

      description: LIST_DESCRIPTION,
      prepareLoadout: () => ({
        descriptions: {
          [TOOLSET_LIST_TOOL]: `${LIST_DESCRIPTION}\n\n${indexLineOf(source)}`,
        },
      }),
      promptSnippet:
        "List the toolsets this build declares, with the tools inside each",
      promptGuidelines: [
        "Use toolset-list when the tool you want is not in your tool list: it names every toolset, the tools inside it and what each is for.",
        "A tool in a group is callable from a codemode script whether the group is loaded or not; call it through tools.<name> there.",
      ],
      executionMode: "parallel",

      parameters: Type.Object({}),

      async execute(_toolCallId: string) {
        const figure = listOf(source);
        return toolResult(listAnswerOf(figure), figure);
      },
    });
  };
