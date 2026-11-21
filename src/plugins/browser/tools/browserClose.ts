import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BRUVTAB_TIMEOUT_MS,
  BROWSER_CLOSE_TOOL,
  BROWSER_TOOLSET,
} from "../constants";
import { answerOf } from "../lib/answer";
import {
  closeSelection,
  failedWords,
  runBruvtab,
  statusOf,
  timeoutWords,
} from "../lib/bridge";
import { figureOf } from "../lib/figure";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  tab_ids: Type.Optional(
    Type.Array(Type.String({ maxLength: 40 }), {
      maxItems: 50,
      description:
        "Tab ids to close, as `a.1.3` (the first column of browser-tabs).",
    }),
  ),

  playing: Type.Optional(
    Type.Boolean({ description: "Close every tab that is making noise." }),
  ),

  muted: Type.Optional(
    Type.Boolean({ description: "Close every tab that is muted." }),
  ),
});

export const browserCloseTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_CLOSE_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "close",
  label: "Close browser tabs",
  description:
    "Closes tabs in the user's browser: the ones named by id, every tab that is making " +
    "noise with `playing`, or every muted tab with `muted`. Closing a tab loses its page " +
    "state, so name the tabs the task named.",
  promptSnippet: "Close browser tabs by id, or by audible/muted state",
  promptGuidelines: [
    "Get the ids from `browser-tabs` first — a guessed id closes whatever sits there.",
    "`playing` and `muted` act on every matching tab at once, so use them only when the task asked for a sweep.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const ids = params.tab_ids ?? [];
    const playing = params.playing ?? false;
    const muted = params.muted ?? false;

    if (ids.length === 0 && !playing && !muted) {
      const figure = figureOf({
        action: "close",
        status: "failed",
        startedAt,
        error: "nothing to close — name tab_ids, or set playing or muted",
      });
      return toolResult(answerOf(figure), figure);
    }

    const selection = closeSelection(ids, playing, muted);
    const outcome = await runBruvtab(selection.args);
    const failure = statusOf(outcome);

    const figure = figureOf({
      action: "close",
      status: failure ?? "ok",
      startedAt,
      closed:
        failure === null
          ? Math.max(selection.ids, playing || muted ? 1 : 0)
          : 0,
      value: selection.what,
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
