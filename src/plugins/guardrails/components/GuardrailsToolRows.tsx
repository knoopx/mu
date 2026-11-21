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
  GUARDRAILS_COVERAGE_TOOL,
  GUARDRAILS_FIXTURE_TOOL,
  GUARDRAILS_LIST_TOOL,
  GUARDRAILS_PERMIT_TOOL,
  GUARDRAILS_UPDATE_TOOL,
  GUARDRAILS_TEST_TOOL,
} from "../constants";
import {
  GUARDRAILS_BADGE_VARIANTS,
  guardrailsNoteOf,
  guardrailsScopeOf,
  guardrailsTailOf,
  guardrailsToolViewOf,
  type GuardrailsToolView,
} from "../lib/toolView";

const TOOL_NAMES: readonly string[] = [
  GUARDRAILS_TEST_TOOL,
  GUARDRAILS_FIXTURE_TOOL,
  GUARDRAILS_COVERAGE_TOOL,
  GUARDRAILS_LIST_TOOL,
  GUARDRAILS_UPDATE_TOOL,
  GUARDRAILS_PERMIT_TOOL,
];

const RUNNING_TEXT: Record<string, string> = {
  [GUARDRAILS_TEST_TOOL]: "running the suite",
  [GUARDRAILS_FIXTURE_TOOL]: "writing fixtures",
  [GUARDRAILS_COVERAGE_TOOL]: "reading sessions",
  [GUARDRAILS_LIST_TOOL]: "listing the rules",
  [GUARDRAILS_UPDATE_TOOL]: "writing the rules",
  [GUARDRAILS_PERMIT_TOOL]: "waiting for the person's answer",
};

const EMPTY_TEXT: Record<string, string> = {
  [GUARDRAILS_TEST_TOOL]: "the suites hold no fixtures",
  [GUARDRAILS_FIXTURE_TOOL]: "nothing to write",
  [GUARDRAILS_COVERAGE_TOOL]: "no rules to have fired",
  [GUARDRAILS_LIST_TOOL]: "the store holds no rules",
  [GUARDRAILS_UPDATE_TOOL]: "no rule landed",
  [GUARDRAILS_PERMIT_TOOL]: "the guardrail was not released",
};

const GUARDRAILS_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "guardrails",
  clean: ["empty"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing to report",
  stated: {},
};

const GUARDRAILS_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "warn",
};

const GUARDRAILS_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "warning",
  failed: "close",
};

export function isGuardrailsTool(name: string): boolean {
  return TOOL_NAMES.includes(name.toLowerCase());
}

export const guardrailsToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    guardrailsToolViewOf(item.name, item.details, item.status),
    GUARDRAILS_WORDS,
    (_tool, view) =>
      headerLineOf(guardrailsScopeOf(view), guardrailsTailOf(view)),
  );

export const guardrailsChipsOf = (
  item: ToolTranscriptItem,
): readonly ToolRowCell[] => {
  const view = guardrailsToolViewOf(item.name, item.details, item.status);
  return view === null ? [] : view.cells;
};

export interface GuardrailsToolRowsProps {
  item: ToolTranscriptItem;
}

export function GuardrailsToolRows({
  item,
}: GuardrailsToolRowsProps): JSX.Element {
  const view: GuardrailsToolView | null = guardrailsToolViewOf(
    item.name,
    item.details,
    item.status,
  );

  return (
    <ToolAnswerBody
      item={item}
      view={view}
      sections={view === null ? [] : view.sections}
      sectionVariants={GUARDRAILS_BADGE_VARIANTS}
      error={view === null ? "" : guardrailsNoteOf(view)}
      failure="the suite run failed"
      tones={GUARDRAILS_STATUS_TONES}
      icons={GUARDRAILS_STATUS_ICONS}
    />
  );
}
