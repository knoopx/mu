import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BRUVTAB_TIMEOUT_MS,
  BROWSER_NAVIGATE_TOOL,
  BROWSER_TOOLSET,
  MAX_TARGET_CHARS,
  MAX_URL_CHARS,
} from "../constants";
import { answerOf } from "../lib/answer";
import { failedWords, runBruvtab, statusOf, timeoutWords } from "../lib/bridge";
import { figureOf } from "../lib/figure";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  tab_id: Type.String({
    maxLength: MAX_TARGET_CHARS,
    description:
      "Which tab to send somewhere else, as `a.1.3` (from browser-tabs).",
  }),

  url: Type.String({
    maxLength: MAX_URL_CHARS,
    description: "The address to load in that tab.",
  }),
});

export const browserNavigateTool: PluginTool<typeof Parameters, BrowserFigure> =
  {
    name: BROWSER_NAVIGATE_TOOL,
    toolsets: [BROWSER_TOOLSET],
    icon: "public",
    label: "Navigate a browser tab",
    description:
      "Points one open tab at a new URL instead of opening another tab for it — the way to walk a " +
      "page through a sequence of addresses, or to reuse a tab the task no longer needs. It replaces " +
      "what the tab was showing.",
    promptSnippet: "Send one open browser tab to a new URL",
    promptGuidelines: [
      "Name the tab from `browser-tabs`; a bare number is not an id.",
      "After the call, read the page with `browser-text` rather than assuming the load finished.",
    ],
    executionMode: "sequential",
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const startedAt = Date.now();
      const tab = params.tab_id.trim();
      const url = params.url.trim();

      if (tab === "" || url === "") {
        const figure = figureOf({
          action: "navigate",
          status: "failed",
          startedAt,
          tab,
          url,
          error:
            tab === ""
              ? "no tab named — give tab_id as `a.1.3` from browser-tabs"
              : "no URL to load — give url",
        });
        return toolResult(answerOf(figure), figure);
      }

      const outcome = await runBruvtab(["navigate", tab, url]);
      const failure = statusOf(outcome);
      const refused = failure === null && outcome.stderr.trim() !== "";

      const figure = figureOf({
        action: "navigate",
        status: failure ?? (refused ? "failed" : "ok"),
        startedAt,
        tab,
        url,
        error:
          failure === "timeout"
            ? timeoutWords(BRUVTAB_TIMEOUT_MS)
            : failure !== null || refused
              ? failedWords(outcome)
              : "",
      });
      return toolResult(answerOf(figure), figure);
    },
  };
