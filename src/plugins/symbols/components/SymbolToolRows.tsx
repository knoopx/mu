import type { JSX } from "react";
import { type IconName } from "adwaita-gpuix";

import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import {
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import {
  type ToolRowCell,
  type ToolRowTone,
} from "../../core/lib/ui/toolRowPaint";
import {
  SYMBOLS_DEPENDENCIES_TOOL,
  SYMBOLS_FIND_TOOL,
  SYMBOLS_OUTLINE_TOOL,
  SYMBOLS_COMMAND_NAMES,
  SYMBOLS_REFERENCES_TOOL,
  SYMBOL_KIND_BADGES,
} from "../constants";
import { symbolsToolViewOf } from "../lib/toolView";
import type { SymbolsToolView } from "../types";

const RUNNING_TEXT: Record<string, string> = {
  [SYMBOLS_OUTLINE_TOOL]: "reading the file's definitions",
  [SYMBOLS_FIND_TOOL]: "reading the project's definitions",
  [SYMBOLS_REFERENCES_TOOL]: "looking for the name",
  [SYMBOLS_DEPENDENCIES_TOOL]: "reading who imports whom",
};

const EMPTY_TEXT: Record<string, string> = {
  [SYMBOLS_OUTLINE_TOOL]: "no definitions in this file",
  [SYMBOLS_FIND_TOOL]: "no definition of that name",
  [SYMBOLS_REFERENCES_TOOL]: "nothing else says that name",
  [SYMBOLS_DEPENDENCIES_TOOL]: "no imports either way",
};

const SCOPE_LABELS: Record<string, string> = {
  [SYMBOLS_OUTLINE_TOOL]: "file",
  [SYMBOLS_FIND_TOOL]: "name",
  [SYMBOLS_REFERENCES_TOOL]: "name",
  [SYMBOLS_DEPENDENCIES_TOOL]: "file",
};

const SYMBOLS_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "reading the project",
  clean: ["empty"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing found",
  stated: { unsupported: "no grammar for that language" },
};

const SYMBOLS_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "warn",
};

const SYMBOLS_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "warning",
};

export function isSymbolsCommand(name: string): boolean {
  return SYMBOLS_COMMAND_NAMES.includes(name.toLowerCase());
}

export const symbolsToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    symbolsToolViewOf(item.name, item.args, item.details),
    SYMBOLS_WORDS,
    headOf,
  );

function headOf(tool: string, view: SymbolsToolView): string {
  return headerLineOf(cellOf(view, SCOPE_LABELS[tool] ?? "scope"), [
    view.headline,
  ]);
}

export function symbolsChipsOf(
  item: ToolTranscriptItem,
): readonly ToolRowCell[] {
  const view = symbolsToolViewOf(item.name, item.args, item.details);
  if (view === null) return [];
  const scope = SCOPE_LABELS[item.name.toLowerCase()] ?? "scope";
  return view.cells.filter((cell) => cell.label !== scope);
}

function cellOf(view: SymbolsToolView, label: string): string {
  return view.cells.find((cell) => cell.label === label)?.value ?? "";
}

export interface SymbolToolRowsProps {
  item: ToolTranscriptItem;
}

export function SymbolToolRows({ item }: SymbolToolRowsProps): JSX.Element {
  const view = symbolsToolViewOf(item.name, item.args, item.details);

  return (
    <ToolAnswerBody
      item={item}
      view={view}
      sections={
        view === null || view.rows.length === 0
          ? []
          : [{ title: "", rows: view.rows }]
      }
      sectionVariants={SYMBOL_KIND_BADGES}
      error={view?.note ?? ""}
      failure="the symbol read failed"
      tones={SYMBOLS_STATUS_TONES}
      icons={SYMBOLS_STATUS_ICONS}
    />
  );
}
