import type { JSX } from "react";
import type { BadgeVariant, IconName } from "adwaita-gpuix";

import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import {
  errorLineOf,
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import type { ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import {
  MEMORY_CATALOG_TOOL,
  MEMORY_HISTORY_TOOL,
  MEMORY_LABEL,
} from "../constants";
import { headLineOf } from "../lib/answer";
import {
  memoryChipsOf,
  memoryFigureOf,
  memoryRowsOf,
  isMemoryCommand,
} from "../lib/view";
import type { MemoryFigure } from "../types";

const RUNNING_TEXT: Record<string, string> = {
  [MEMORY_CATALOG_TOOL]: "listing the store",
  "memory-search": "searching the store",
  "memory-get": "reading the record",
  "memory-add": "writing the record",
  "memory-update": "changing the record",
  "memory-forget": "removing the record",
  [MEMORY_HISTORY_TOOL]: "reading the record's versions",
};

const EMPTY_TEXT: Record<string, string> = {
  [MEMORY_CATALOG_TOOL]: "the scope holds nothing",
  "memory-search": "nothing matches those words",
  "memory-get": "no such concept",
  "memory-forget": "nothing to remove",
  [MEMORY_HISTORY_TOOL]: "no versions recorded",
};

const MEMORY_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "reading the memory store",
  clean: ["no-results", "not-found", "empty"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing to show",
  stated: {},
};

const MEMORY_TONES: Readonly<Record<string, ToolRowTone>> = {
  rejected: "warn",
  conflict: "warn",
};

const MEMORY_ICONS: Readonly<Record<string, IconName>> = {
  conflict: "warning",
  rejected: "error",
};

const VARIANTS: Readonly<Record<string, BadgeVariant>> = {
  Person: "secondary",
  Company: "secondary",
  Team: "secondary",
  System: "secondary",
  Integration: "secondary",
  Meeting: "secondary",
  Initiative: "secondary",
  Preference: "secondary",
  Decision: "secondary",
  Procedure: "secondary",
  Fact: "secondary",
  Episode: "secondary",
  Reference: "secondary",
};

export const memoryPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(item, memoryFigureOf(item.details), MEMORY_WORDS, headOf);

function headOf(tool: string, figure: MemoryFigure): string {
  if (figure.status !== "ok" && figure.status !== "empty")
    return headerLineOf(figure.query === "" ? tool : figure.query, [
      errorLineOf(figure.error),
    ]);
  return headLineOf(figure);
}

export interface MemoryToolRowsProps {
  item: ToolTranscriptItem;
}

export function MemoryToolRows({ item }: MemoryToolRowsProps): JSX.Element {
  const figure = memoryFigureOf(item.details);

  return (
    <ToolAnswerBody
      item={item}
      view={figure}
      rows={memoryRowsOf(figure)}
      variants={VARIANTS}
      tones={MEMORY_TONES}
      icons={MEMORY_ICONS}
      error={figure === null ? "" : figure.error}
      failure={`${MEMORY_LABEL.toLowerCase()} write failed`}
    />
  );
}

export const memoryChipsFor = (item: ToolTranscriptItem) =>
  memoryChipsOf(memoryFigureOf(item.details));
