import { mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";

import { Type } from "typebox";

import { scopeLabel, toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BRUVTAB_TIMEOUT_MS,
  BROWSER_SCREENSHOT_TOOL,
  BROWSER_TOOLSET,
  DEFAULT_SCREENSHOT_NAME,
  JSON_FLAG,
  MAX_TARGET_CHARS,
} from "../constants";
import { answerOf } from "../lib/answer";
import { failedWords, runBruvtab, statusOf, timeoutWords } from "../lib/bridge";
import { figureOf } from "../lib/figure";
import { screenshotOf } from "../lib/page";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  tab: Type.Optional(
    Type.String({
      maxLength: MAX_TARGET_CHARS,
      description:
        "Tab to capture, as `a.1.3` (from browser-tabs). Empty captures the tab the browser is showing.",
    }),
  ),

  path: Type.Optional(
    Type.String({
      maxLength: 500,
      description: `Where to write the PNG, relative to the working folder (default ${DEFAULT_SCREENSHOT_NAME}).`,
    }),
  ),
});

export const browserScreenshotTool: PluginTool<
  typeof Parameters,
  BrowserFigure
> = {
  name: BROWSER_SCREENSHOT_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "image",
  label: "Screenshot a browser tab",
  description:
    "Writes a PNG of what the browser is showing — the picture a chart, a canvas or a broken " +
    "layout leaves, which no text read carries. The file lands in the working folder, and the " +
    "answer names the path.",
  promptSnippet: "Capture the visible browser tab as a PNG file",
  promptGuidelines: [
    "A screenshot is the read to take when the question is about appearance: a chart, a canvas, a layout, a dialog.",
    "Only the tab the window is showing gets captured, so activate the tab you want first.",
    "The PNG goes in the working folder — name `path` when the task said where it belongs.",
  ],
  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const tab = (params.tab ?? "").trim();
    const asked = (params.path ?? "").trim();
    const target = resolve(
      process.cwd(),
      isAbsolute(asked)
        ? asked
        : asked === ""
          ? DEFAULT_SCREENSHOT_NAME
          : asked,
    );

    const outcome = await runBruvtab([
      "screenshot",
      JSON_FLAG,
      ...(tab === "" ? [] : [tab]),
    ]);
    const failure = statusOf(outcome);

    if (failure !== null) {
      const figure = figureOf({
        action: "screenshot",
        status: failure,
        startedAt,
        tab,
        path: scopeLabel(target),
        error:
          failure === "timeout"
            ? timeoutWords(BRUVTAB_TIMEOUT_MS)
            : failedWords(outcome),
      });
      return toolResult(answerOf(figure), figure);
    }

    const shot = screenshotOf(outcome.stdout);
    if (shot.data === "") {
      const figure = figureOf({
        action: "screenshot",
        status: "failed",
        startedAt,
        tab,
        path: scopeLabel(target),
        error: "the browser answered with no image — is that window on screen?",
      });
      return toolResult(answerOf(figure), figure);
    }

    const image = Buffer.from(shot.data, "base64");
    try {
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, image);
    } catch (error: unknown) {
      const figure = figureOf({
        action: "screenshot",
        status: "failed",
        startedAt,
        tab: shot.tab === "" ? tab : shot.tab,
        path: scopeLabel(target),
        error: `the screenshot could not be written to ${scopeLabel(target)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
      return toolResult(answerOf(figure), figure);
    }

    const figure = figureOf({
      action: "screenshot",
      status: "ok",
      startedAt,
      tab: shot.tab === "" ? tab : shot.tab,
      window: shot.window,
      path: scopeLabel(target),
      bytes: image.length,
    });
    return toolResult(answerOf(figure), figure);
  },
};
