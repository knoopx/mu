import {
  detailNumber,
  detailRows,
  detailText,
  figureOf,
} from "../../core/lib/agent/toolDetails";
import { changesWordsOf } from "../../core/lib/agent/toolText";
import {
  clipText,
  counted,
  partsLine,
  rowLineOf,
} from "../../core/lib/agent/toolText";
import { outcomeOf } from "../../core/lib/utils/edits";
import { editRowsOf } from "../../core/lib/ui/editRows";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { ToolPaintRow } from "../../core/lib/ui/toolRowPaint";
import {
  MARKDOWN_EDIT_TOOL,
  MARKDOWN_ICON,
  MARKDOWN_WRITE_TOOL,
} from "../constants";
import type { EditOutcome } from "../../core/lib/utils/edits";
import type { DocumentFigure, DocumentStatus } from "../types";

const STATUSES: readonly DocumentStatus[] = ["shown", "empty", "refused"];

export const MARKDOWN_TOOLS: readonly string[] = [
  MARKDOWN_WRITE_TOOL,
  MARKDOWN_EDIT_TOOL,
];

export const isMarkdownCommand = (name: string): boolean =>
  MARKDOWN_TOOLS.includes(name.toLowerCase());

export function documentFigureOf(details: unknown): DocumentFigure | null {
  return figureOf<
    DocumentFigure,
    DocumentStatus,
    Omit<DocumentFigure, "status">
  >(
    details,
    STATUSES,
    (figure) => ({
      path: detailText(figure.path),
      text: detailText(figure.text),
      lines: detailNumber(figure.lines),
      words: detailNumber(figure.words),
      chars: detailNumber(figure.chars),
      applied: detailNumber(figure.applied),
      refused: detailNumber(figure.refused),
      changes: detailRows<EditOutcome>(figure.changes, outcomeOf),
      error: detailText(figure.error),
    }),
    ["changes"],
  );
}

const RUNNING: Readonly<Record<string, string>> = {
  [MARKDOWN_WRITE_TOOL]: "writing the document",
  [MARKDOWN_EDIT_TOOL]: "editing the document",
};

const measuresOf = (figure: DocumentFigure): string =>
  partsLine(counted(figure.lines, "line"), counted(figure.words, "word"));

const refusalLine = (error: string): string =>
  clipText(error.split(/(?<=[.!?])\s/)[0] ?? error, 96);

export function documentPreviewOf(item: ToolTranscriptItem): string {
  if (item.status === "running")
    return RUNNING[item.name.toLowerCase()] ?? "working on the document";

  const figure = documentFigureOf(item.details);
  if (figure === null) return "";

  if (figure.status === "refused") return refusalLine(figure.error);
  if (figure.status === "empty") return "the buffer holds no markup";

  if (item.name.toLowerCase() === MARKDOWN_EDIT_TOOL)
    return partsLine(
      `${String(figure.applied)} of ${String(figure.applied + figure.refused)} changes`,
      measuresOf(figure),
    );

  return measuresOf(figure);
}

export function documentRowsOf(figure: DocumentFigure | null): ToolPaintRow[] {
  if (figure === null) return [];

  return editRowsOf(figure.changes);
}

export const changesLineOf = (figure: DocumentFigure): string =>
  figure.changes.length === 0 ? "" : changesWordsOf(figure);
