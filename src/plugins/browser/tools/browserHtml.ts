import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { BROWSER_HTML_TOOL, BROWSER_TOOLSET } from "../constants";
import { pageCharsParam, tabIdsParam } from "../lib/params";
import { readTabs } from "../lib/read";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  tab_ids: tabIdsParam(),
  max_chars: pageCharsParam("markup"),
});

export const browserHtmlTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_HTML_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "code",
  label: "Browser tab markup",
  description:
    "Reads the rendered HTML of open browser tabs — the markup as the page left the DOM, with " +
    "scripts already run. That is how you pull links, tables or structure out of a page that a " +
    "plain fetch would have returned empty. Read-only.",
  promptSnippet: "Read the rendered HTML of open browser tabs",
  promptGuidelines: [
    "Ask for the tabs you need by id: reading every open tab burns the budget on pages nobody asked about.",
    "Markup is capped per tab, and the answer says so — read one tab with a bigger `max_chars` instead of assuming you saw the document.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return readTabs("html", params.tab_ids ?? [], params.max_chars);
  },
};
