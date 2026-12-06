// Reading the nu figure back out of a tool result details, and the words the
// transcript prints for it. Same shape as the `lib/view.ts` of the other
// plugins, so the nu band is painted by the same code path as a duckdb or
// github one.
import {
  detailFlag,
  detailList,
  detailNumber,
  detailRecord,
  detailStrings,
  detailText,
  figureOf,
} from "../../lib/agent/toolDetails";
import {
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../lib/agent/toolPreview";
import { ownsCommand } from "../../lib/agent/toolNames";
import { countLabel } from "../../lib/utils/measures";
import type { ToolTranscriptItem } from "../../lib/agent/transcriptState";
import { NU_REFUSAL_NOTE, NU_SNIPPET_KEY, NU_TOOL } from "../constants";
import type { NuFigure, NuStatus } from "../types";

const STATUSES: readonly NuStatus[] = ["ok", "empty", "failed"];

export const isNuCommand = (name: string): boolean =>
  ownsCommand([NU_TOOL], name);

export function nuViewOf(details: unknown): NuFigure | null {
  return figureOf<NuFigure, NuStatus, Omit<NuFigure, "status">>(
    details,
    STATUSES,
    (figure) => ({
      kind: detailText(figure.kind),
      steps: detailNumber(figure.steps),
      rows: detailNumber(figure.rows),
      shown: detailNumber(figure.shown),
      head: detailStrings(figure.head),
      cells: detailList<unknown>(figure.cells).map((row) => detailStrings(row)),
      index: detailFlag(figure.index, false),
      header: detailFlag(figure.header, true),
      text: detailText(figure.text),
      source: detailText(figure.source),
      commands: detailStrings(figure.commands),
      snippet: detailText(figure.snippet),
      error: detailText(figure.error),
    }),
  );
}

/**
 * The words the snippet was asked in, read off the call itself. They arrive with
 * the call, long before the run has a figure to answer with, so the band can
 * print the input card while the model is still writing the pipeline.
 */
export function nuSnippetOf(item: ToolTranscriptItem): string {
  const asked = item.args?.[NU_SNIPPET_KEY];
  if (typeof asked === "string" && asked.trim() !== "") return asked;
  return nuViewOf(item.details)?.snippet ?? "";
}

// No status prose of its own. A band says the figures the run reached, and the
// run says the rest: the snippet stands in a card of its own, an answer stands
// in one, and a refusal states its reason. A line announcing that a pipeline is
// running, or that one answered with nothing, repeats all three in words no
// other band spends — github's vocabulary carries a per-kind word and nothing
// more, and duckdb carries none at all.
const NU_WORDS: ToolPreviewVocabulary = {
  running: {},
  runningDefault: "",
  clean: [],
  empty: {},
  emptyDefault: "",
  stated: {},
};

function scopeOf(_tool: string, figure: NuFigure): string {
  // Why a snippet did not run stands on a card of its own, under the snippet
  // it failed in. This line only says that the run did not happen.
  if (figure.status === "failed") return NU_REFUSAL_NOTE;
  if (figure.status === "empty") return "";
  const counts =
    figure.rows > 0
      ? `${countLabel(figure.rows)} ${figure.rows === 1 ? "row" : "rows"} · ${String(figure.steps)} steps`
      : `${figure.kind} · ${String(figure.steps)} steps`;
  // The snippet is the call input: it stands in its own card under the header,
  // so the header line says the figures and never repeats the pipeline.
  return counts;
}

export const nuPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(item, nuViewOf(item.details), NU_WORDS, scopeOf);
