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
  CODE_COMPLEXITY_TOOL,
  CODE_DEAD_CODE_TOOL,
  CODE_DUPLICATES_TOOL,
  CODE_QUALITY_TOOL_NAMES,
  CODE_REVIEW_TOOL,
  CODE_SYMBOL_INSPECT_TOOL,
  CODE_SYMBOL_REFERENCES_TOOL,
  QUALITY_BADGE_VARIANTS,
} from "../constants";
import { qualityCellOf, qualityToolViewOf } from "../lib/toolView";
import type { QualityCell, QualityToolView } from "../types";

const RUNNING_TEXT: Record<string, string> = {
  [CODE_COMPLEXITY_TOOL]: "measuring complexity",
  [CODE_DEAD_CODE_TOOL]: "looking for unused code",
  [CODE_DUPLICATES_TOOL]: "comparing code for clones",
  [CODE_REVIEW_TOOL]: "scoring the change",
  [CODE_SYMBOL_INSPECT_TOOL]: "reading the file's surface",
  [CODE_SYMBOL_REFERENCES_TOOL]: "tracing who calls what",
};

const EMPTY_TEXT: Record<string, string> = {
  [CODE_COMPLEXITY_TOOL]: "nothing over the thresholds",
  [CODE_DEAD_CODE_TOOL]: "nothing unused",
  [CODE_DUPLICATES_TOOL]: "no clones",
  [CODE_REVIEW_TOOL]: "no entities changed",
  [CODE_SYMBOL_INSPECT_TOOL]: "no exports",
  [CODE_SYMBOL_REFERENCES_TOOL]: "no call chain",
};

const SCOPE_LABELS: Record<string, string> = {
  [CODE_COMPLEXITY_TOOL]: "scope",
  [CODE_DEAD_CODE_TOOL]: "scope",
  [CODE_DUPLICATES_TOOL]: "scope",
  [CODE_REVIEW_TOOL]: "target",
  [CODE_SYMBOL_INSPECT_TOOL]: "file",
  [CODE_SYMBOL_REFERENCES_TOOL]: "symbol",
};

const STATED_STATUS: Readonly<Record<string, string>> = {
  unsupported: "no analyser available",
};

const QUALITY_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "warn",
};

const QUALITY_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "warning",
};

const QUALITY_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "reading the project",
  clean: ["empty", "none"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing found",
  stated: STATED_STATUS,
};

export function isCodeQualityCommand(name: string): boolean {
  return CODE_QUALITY_TOOL_NAMES.includes(name.toLowerCase());
}

export const qualityToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    qualityToolViewOf(item.name, item.args, item.details, item.status),
    QUALITY_WORDS,
    headOf,
  );

function headOf(tool: string, view: QualityToolView): string {
  return headerLineOf(qualityCellOf(view, SCOPE_LABELS[tool] ?? "scope"), [
    view.headline,
  ]);
}

export function qualityChipsOf(
  item: ToolTranscriptItem,
): readonly ToolRowCell[] {
  const view = qualityToolViewOf(
    item.name,
    item.args,
    item.details,
    item.status,
  );
  return view === null ? [] : chipCellsOf(item.name.toLowerCase(), view);
}

function chipCellsOf(tool: string, view: QualityToolView): QualityCell[] {
  const scope = SCOPE_LABELS[tool] ?? "scope";
  return view.cells.filter((cell) => cell.label !== scope);
}

export interface QualityToolRowsProps {
  item: ToolTranscriptItem;
}

export function QualityToolRows({ item }: QualityToolRowsProps): JSX.Element {
  const view = qualityToolViewOf(
    item.name,
    item.args,
    item.details,
    item.status,
  );

  return (
    <ToolAnswerBody
      item={item}
      view={view}
      sections={view === null ? [] : view.sections}
      sectionVariants={QUALITY_BADGE_VARIANTS}
      error={view?.note ?? ""}
      failure="the analysis failed"
      tones={QUALITY_STATUS_TONES}
      icons={QUALITY_STATUS_ICONS}
    />
  );
}
