import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import {
  cappedPanelStatusText,
  matchesQuery,
} from "../../core/lib/composer/options";
import { relativeAge } from "../../core/lib/utils/time";
import { fitOneLine } from "../../../utils/truncate";
import { SHELL_HISTORY_CAP, SHELL_ICON } from "../constants";
import type { ShellRun } from "../types";

/** What the line says it will do when it stands at the top of the list. */
const TYPED_CHIP = "run";

/**
 * The rows stand in the order Enter answers them: the line being typed is the
 * first row, and the lines this folder has already run follow it, newest first.
 */
const typedRow = (command: string): ComposerPanelRow => ({
  kind: "option",
  key: command,
  label: command,
  icon: SHELL_ICON,
  figures: [{ text: TYPED_CHIP, chip: true }],
});

const runRow = (run: ShellRun): ComposerPanelRow => ({
  kind: "option",
  key: run.command,
  label: run.command,
  figures: [{ icon: "history", text: relativeAge(new Date(run.ts)) }],
});

export function shellRows(
  runs: readonly ShellRun[],
  query: string,
): ComposerPanelRow[] {
  const typed = query.trim();
  const rows: ComposerPanelRow[] = [];
  const seen = new Set<string>();

  for (const run of runs) {
    if (seen.has(run.command) || run.command === typed) continue;
    if (!matchesQuery(typed, run.command)) continue;
    seen.add(run.command);
    rows.push(runRow(run));
  }

  return typed === "" ? rows : [typedRow(typed), ...rows];
}

const NOTICE_WIDTH = 48;

const saidLine = (command: string): string =>
  `"${fitOneLine(command, NOTICE_WIDTH)}"`;

export interface DropFigure {
  command: string;

  gone: boolean;
}

export const dropNoticeOf = (figure: DropFigure): string =>
  figure.gone
    ? `${saidLine(figure.command)} is gone from this folder's lines`
    : `this folder never ran ${saidLine(figure.command)}`;

export const shellStatusText = (
  total: number,
  query: string,
  visible: number,
): string | undefined =>
  total === 0
    ? undefined
    : cappedPanelStatusText(
        "shell",
        total,
        visible,
        query,
        SHELL_HISTORY_CAP,
        "run from this folder",
      );
