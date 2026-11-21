import type { AdwaitaTheme } from "adwaita-gpuix";

import type { ToolTranscriptItem } from "../agent/transcriptState";
import { clipText } from "../agent/toolText";
import { glyphForText, monoCharsFor, monoTextWidth } from "../ui/tokens";
import { PAGE_INSET } from "../ui/transcriptLayout";
import { codemodeCallDurationOf } from "./answer";
import {
  codemodeCallsOf,
  type CodemodeCall,
  type CodemodeCallStatus,
} from "./calls";

const ARGS_MAX = 80;

export const codemodeBandOf = (
  windowWidth: number | undefined,
  t: AdwaitaTheme,
): number | undefined =>
  windowWidth === undefined
    ? undefined
    : Math.max(0, windowWidth - PAGE_INSET * 2 - t.space.sm * 2);

/** A call line's fixed parts: its mark, its name, the shared duration column and
 *  its own cost. The duration column is the widest of the block, not of the row,
 *  because every line pays for the column it is painted in. */
export function callArgsCharsOf(
  t: AdwaitaTheme,
  band: number,
  line: Pick<CodemodeCallLine, "name" | "cost"> & { durationChars: number },
): number {
  const glyph = glyphForText(t.type.caption);
  const figures =
    line.durationChars === 0
      ? 0
      : glyph + t.space.xs + monoTextWidth(t, line.durationChars);
  const fixed =
    glyph +
    t.space.xs +
    monoTextWidth(t, line.name.length) +
    figures +
    (line.cost === "" ? 0 : monoTextWidth(t, line.cost.length));

  const gaps =
    t.space.xs *
    (2 + (line.cost === "" ? 0 : 1) + (line.durationChars === 0 ? 0 : 1));
  return monoCharsFor(t, band - fixed - gaps);
}

const MAX_CALL_LINES = 8;

export interface CodemodeCallLine {
  status: CodemodeCallStatus;

  name: string;

  args: string;

  duration: string;

  cost: string;

  error: string;
}

export interface CodemodeView {
  calls: CodemodeCallLine[];

  /** How wide the block's duration column stands, in mono characters. */
  durationChars: number;

  earlier: number;

  cost: string;

  fullOutputPath: string;
}

function codemodeCostOf(cost: number): string {
  return `$${cost >= 0.01 ? cost.toFixed(2) : cost.toPrecision(2)}`;
}

function durationOf(call: CodemodeCall): string {
  return call.durationMs === null
    ? ""
    : codemodeCallDurationOf(call.durationMs);
}

function argsOf(args: string, chars: number): string {
  const budget = Math.min(ARGS_MAX, chars) - 1;
  return budget <= 0 ? "" : clipText(args, budget);
}

function lineOf(call: CodemodeCall, argsChars: number): CodemodeCallLine {
  const duration = durationOf(call);
  const cost = call.cost === null ? "" : codemodeCostOf(call.cost);
  return {
    status: call.status,
    name: call.name,
    args: argsOf(call.args, argsChars),
    duration,
    cost,
    error: call.error,
  };
}

function modelCostOf(calls: readonly CodemodeCall[]): string {
  const priced = calls.filter((call) => call.cost !== null);
  if (priced.length <= 1) return "";
  const total = priced.reduce((sum, call) => sum + (call.cost ?? 0), 0);
  return `Model calls: ${codemodeCostOf(total)}`;
}

export interface CodemodeViewFit {
  theme?: AdwaitaTheme;

  band?: number | undefined;
}

export function codemodeViewOf(
  item: ToolTranscriptItem,
  fit: CodemodeViewFit = {},
): CodemodeView {
  const { calls, fullOutputPath } = codemodeCallsOf(item.details);
  const earlier = Math.max(0, calls.length - MAX_CALL_LINES);

  const theme = fit.theme;
  const band = fit.band;

  const shown = calls.slice(earlier);
  const durationChars = shown.reduce(
    (widest, call) => Math.max(widest, durationOf(call).length),
    0,
  );

  return {
    calls: shown.map((call) => {
      const cost = call.cost === null ? "" : codemodeCostOf(call.cost);
      const chars =
        theme === undefined || band === undefined
          ? ARGS_MAX
          : callArgsCharsOf(theme, band, {
              name: call.name,
              cost,
              durationChars,
            });
      return lineOf(call, chars);
    }),
    durationChars,
    earlier,
    cost: modelCostOf(calls),
    fullOutputPath,
  };
}
