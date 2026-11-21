import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BROWSER_TABS_TOOL,
  BROWSER_TOOLSET,
  DEFAULT_TAB_LIMIT,
  MAX_TAB_LIMIT,
} from "../constants";
import { answerOf } from "../lib/answer";
import { fetchTabs } from "../lib/bridge";
import { figureOf } from "../lib/figure";
import { browserLabelOf } from "../lib/tabs";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  limit: Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_TAB_LIMIT,
      description: `Tabs to list (default ${String(DEFAULT_TAB_LIMIT)}). The answer says how many it left out.`,
    }),
  ),
});

export const browserTabsTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_TABS_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "list",
  label: "Browser tabs",
  description:
    "Lists the tabs open in the user's browser, each with the id that names it " +
    "(`a.1.3`), its title, its URL and whether it is making noise or is muted. " +
    "Read-only: it changes nothing in the browser.",
  promptSnippet:
    "List the browser's open tabs with the ids the other tools take",
  promptGuidelines: [
    "Read `browser-tabs` before any tool that names a tab, because the id, not the title, is what those tools take.",
    "An empty answer means the browser is not open with its BruvTab extension connected — that is a fact about the browser, not a call to retry.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const limit = params.limit ?? DEFAULT_TAB_LIMIT;
    const read = await fetchTabs();
    const shown = read.tabs.slice(0, limit);

    const figure = figureOf({
      action: "tabs",
      status:
        read.status !== "ok"
          ? read.status
          : shown.length === 0
            ? "empty"
            : "ok",
      startedAt,
      browser: browserLabelOf(read.tabs),
      tabs: shown,
      total: read.tabs.length,
      omitted: Math.max(0, read.tabs.length - shown.length),
      error: read.error,
      limit,
    });
    return toolResult(answerOf(figure), figure);
  },
};
