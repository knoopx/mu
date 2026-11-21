import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { BROWSER_TEXT_TOOL, BROWSER_TOOLSET } from "../constants";
import { pageCharsParam, tabIdsParam } from "../lib/params";
import { readTabs } from "../lib/read";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  tab_ids: tabIdsParam(),
  max_chars: pageCharsParam("text"),
});

export const browserTextTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_TEXT_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "article",
  label: "Browser tab text",
  description:
    "Reads the visible text of open browser tabs as the user sees it, with the page already " +
    "rendered and logged in. That is how a page behind a login or drawn by script gets read " +
    "without fetching it again. Read-only.",
  promptSnippet: "Read the visible text of open browser tabs",
  promptGuidelines: [
    "Name the tabs you want by id from `browser-tabs` — reading every open tab spends the budget on pages nobody asked about.",
    "Each tab is cut at `max_chars` and the answer says so; re-read the one tab that matters with a larger limit instead of assuming you saw the whole page.",
    "A tab that answers with nothing but a shell draws itself later — wait, or read `browser-html` for the markup.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return readTabs("text", params.tab_ids ?? [], params.max_chars);
  },
};
