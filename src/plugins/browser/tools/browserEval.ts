import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BRUVTAB_TIMEOUT_MS,
  BROWSER_EVAL_TOOL,
  BROWSER_TOOLSET,
  MAX_EXPRESSION_CHARS,
  MAX_TARGET_CHARS,
} from "../constants";
import { answerOf } from "../lib/answer";
import { failedWords, runBruvtab, statusOf, timeoutWords } from "../lib/bridge";
import { figureOf } from "../lib/figure";
import { valueOf } from "../lib/page";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  expression: Type.String({
    maxLength: MAX_EXPRESSION_CHARS,
    description:
      "A JavaScript expression evaluated in the page, such as `document.title` or " +
      "`[...document.querySelectorAll('a')].map(a => a.href)`. An expression, not a script: it answers with a value.",
  }),

  tab: Type.Optional(
    Type.String({
      maxLength: MAX_TARGET_CHARS,
      description:
        "Which tab to run it in: the id `a.1.3`, or a word from the title or URL. Empty runs it in the active tab.",
    }),
  ),
});

export const browserEvalTool: PluginTool<typeof Parameters, BrowserFigure> = {
  name: BROWSER_EVAL_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "javascript",
  label: "Run JavaScript in a tab",
  description:
    "Evaluates one JavaScript expression inside a browser tab and answers with the value, so page " +
    "state that only exists after the page drew itself becomes readable: a title, an input's value, " +
    "localStorage, the hrefs a list really holds. It runs with the page's own access, and it does not change the page.",
  promptSnippet:
    "Evaluate a JavaScript expression in a browser tab and read the value",
  promptGuidelines: [
    "Reach for `browser-eval` when the fact lives only in the running page — a fetch or a text read will not see it.",
    "Keep the expression an expression, and let the page hand back a value; reading a long list is better done by mapping it down to what you need.",
    "A call runs where the page runs, with the page's reach. Do not write to the page or to storage from this tool.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const expression = params.expression.trim();
    const tab = (params.tab ?? "").trim();

    if (expression === "") {
      const figure = figureOf({
        action: "eval",
        status: "failed",
        startedAt,
        tab,
        error: "no expression to evaluate — give expression",
      });
      return toolResult(answerOf(figure), figure);
    }

    const outcome = await runBruvtab([
      "eval",
      expression,
      ...(tab === "" ? [] : [tab]),
    ]);
    const failure = statusOf(outcome);

    const figure = figureOf({
      action: "eval",
      status: failure ?? "ok",
      startedAt,
      tab,
      expression,
      value: failure === null ? valueOf(outcome.stdout) : "",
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
