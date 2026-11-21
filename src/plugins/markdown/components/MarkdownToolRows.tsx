import type { IconName } from "adwaita-gpuix";
import type { JSX } from "react";

import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import { toolNoteOf } from "../../core/lib/agent/toolPreview";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { MARKDOWN_ICON, REFUSED_ICON } from "../constants";
import { documentFigureOf, documentRowsOf } from "../lib/view";
import type { DocumentFigure } from "../types";

const STATUS_ICONS: Readonly<Record<string, IconName>> = {
  shown: MARKDOWN_ICON,
  empty: MARKDOWN_ICON,
  refused: REFUSED_ICON,
};

const STATUS_TONES: Readonly<
  Record<string, "bad" | "warn" | "ok" | "neutral">
> = {
  refused: "bad",
  empty: "warn",
};

const EMPTY_NOTE = "the buffer holds no markup, so the pane draws no page";

const FAILURE_NOTE = "the document was not moved";

const moveNoteOf = (
  item: ToolTranscriptItem,
  figure: DocumentFigure | null,
): string =>
  toolNoteOf(
    item,
    figure !== null && figure.status === "empty" ? EMPTY_NOTE : "",
    FAILURE_NOTE,
  );

export function markdownHasBody(item: ToolTranscriptItem): boolean {
  if (item.status === "running") return true;

  const figure = documentFigureOf(item.details);

  if (figure === null) return true;

  if (documentRowsOf(figure).length > 0) return true;
  return moveNoteOf(item, figure) !== "";
}

export interface MarkdownToolRowsProps {
  item: ToolTranscriptItem;
}

export function MarkdownToolRows({ item }: MarkdownToolRowsProps): JSX.Element {
  const figure: DocumentFigure | null = documentFigureOf(item.details);

  return (
    <ToolAnswerBody
      item={item}
      view={figure}
      rows={documentRowsOf(figure)}
      error={figure !== null && figure.status === "empty" ? EMPTY_NOTE : ""}
      failure={FAILURE_NOTE}
      icons={STATUS_ICONS}
      tones={STATUS_TONES}
    />
  );
}
