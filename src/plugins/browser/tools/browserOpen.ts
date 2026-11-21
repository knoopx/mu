import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BRUVTAB_TIMEOUT_MS,
  BROWSER_OPEN_TOOL,
  BROWSER_TOOLSET,
  MAX_TARGET_CHARS,
  MAX_URL_CHARS,
} from "../constants";
import { answerOf } from "../lib/answer";
import { failedWords, runBruvtab, statusOf, timeoutWords } from "../lib/bridge";
import { figureOf } from "../lib/figure";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  urls: Type.Array(Type.String({ maxLength: MAX_URL_CHARS }), {
    minItems: 1,
    maxItems: 20,
    description: "URLs to open, one new tab each.",
  }),

  window: Type.Optional(
    Type.String({
      maxLength: MAX_TARGET_CHARS,
      description:
        "Where to open them, as `client.window_id` such as `a.1` (from browser-tabs). " +
        "`a.0` opens a new window. Empty opens them in the front window of the first ready browser.",
    }),
  ),
});

export const browserOpenTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_OPEN_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "add",
  label: "Open browser tabs",
  description:
    "Opens URLs in new tabs of the user's real browser — the one they are looking at, with " +
    "their sessions and logins. Give `window` to choose the window; leave it out to use the " +
    "front window. This changes the browser, so open a tab only where the task asks for one.",
  promptSnippet: "Open URLs in new browser tabs",
  promptGuidelines: [
    "Reach for `web-fetch` to read a page, and `browser-open` only when the human asked to see it, or the page needs their browser.",
    "A page already open is navigated with `browser-navigate` rather than opened again beside itself.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const urls = params.urls
      .map((url) => url.trim())
      .filter((url) => url !== "");
    const window = (params.window ?? "").trim();

    if (urls.length === 0) {
      const figure = figureOf({
        action: "open",
        status: "failed",
        startedAt,
        error: "no URL to open — give urls with at least one address",
        window,
      });
      return toolResult(answerOf(figure), figure);
    }

    const outcome = await runBruvtab([
      "open",
      ...(window === "" ? [] : [window]),
      ...urls,
    ]);
    const failure = statusOf(outcome);

    const figure = figureOf({
      action: "open",
      status: failure ?? "ok",
      startedAt,
      opened: failure === null ? urls.length : 0,
      window,
      error:
        failure === null
          ? ""
          : failure === "timeout"
            ? timeoutWords(BRUVTAB_TIMEOUT_MS)
            : failedWords(outcome),
    });
    return toolResult(answerOf(figure), figure);
  },
};
