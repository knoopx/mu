import type { JSX } from "react";
import type { BadgeVariant, IconName } from "adwaita-gpuix";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";
import {
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../lib/agent/toolPreview";
import type {
  ToolPaintRow,
  ToolPaintSection,
  ToolRowCell,
  ToolRowTone,
} from "../lib/ui/toolRowPaint";
import type { ToolBandTone } from "../lib/ui/transcriptLayout";
import { ToolAnswerBody } from "./ToolAnswerBody";

const CLEAN_STATUSES = ["no-results", "not-found"];

export interface ToolReaderRows<View extends { status: string }> {
  viewOf: (item: ToolTranscriptItem) => View | null;

  running: Readonly<Record<string, string>>;

  runningDefault: string;

  empty: Readonly<Record<string, string>>;

  emptyDefault: string;

  clean?: readonly string[];

  stated?: Readonly<Record<string, string>>;

  scopeOf: (tool: string, view: View) => string;

  rowsOf?: (view: View) => readonly ToolPaintRow[];

  sectionsOf?: (view: View) => readonly ToolPaintSection[];

  chipsOf?: (view: View) => readonly ToolRowCell[];

  errorOf?: (view: View) => string;

  failure: string;

  toneOf?: (view: View) => ToolBandTone | undefined;

  variants?: Readonly<Record<string, BadgeVariant>>;
  sectionVariants?: Readonly<Record<string, BadgeVariant>>;

  tones?: Readonly<Record<string, ToolRowTone>>;
  icons?: Readonly<Record<string, IconName>>;

  leadOf?: (view: View) => JSX.Element | null;

  extraOf?: (view: View) => JSX.Element | null;

  runningRows?: number;
}

export interface ToolReaderAnswers {
  preview(item: ToolTranscriptItem): string;
  chips(item: ToolTranscriptItem): readonly ToolRowCell[];
  body(item: ToolTranscriptItem): JSX.Element;
  tone?(item: ToolTranscriptItem): ToolBandTone | undefined;
}

function wordsOf<View extends { status: string }>(
  reader: ToolReaderRows<View>,
): ToolPreviewVocabulary {
  return {
    running: reader.running,
    runningDefault: reader.runningDefault,
    clean: reader.clean ?? CLEAN_STATUSES,
    empty: reader.empty,
    emptyDefault: reader.emptyDefault,
    stated: reader.stated ?? {},
  };
}

export function toolReaderOf<View extends { status: string }>(
  reader: ToolReaderRows<View>,
): ToolReaderAnswers {
  const words = wordsOf(reader);

  const answers: ToolReaderAnswers = {
    preview: (item) =>
      toolPreviewLine(item, reader.viewOf(item), words, reader.scopeOf),

    chips: (item) => {
      const view = reader.viewOf(item);
      return view === null ? [] : (reader.chipsOf?.(view) ?? []);
    },

    body: (item) => {
      const view = reader.viewOf(item);

      return (
        <ToolAnswerBody
          item={item}
          view={view}
          rows={view === null ? [] : (reader.rowsOf?.(view) ?? [])}
          sections={view === null ? [] : (reader.sectionsOf?.(view) ?? [])}
          variants={reader.variants ?? {}}
          {...(reader.sectionVariants === undefined
            ? {}
            : { sectionVariants: reader.sectionVariants })}
          tones={reader.tones ?? {}}
          icons={reader.icons ?? {}}
          {...(reader.runningRows === undefined
            ? {}
            : { runningRows: reader.runningRows })}
          lead={view === null ? null : (reader.leadOf?.(view) ?? null)}
          extra={view === null ? null : (reader.extraOf?.(view) ?? null)}
          error={view === null ? "" : (reader.errorOf?.(view) ?? "")}
          failure={reader.failure}
        />
      );
    },
  };

  if (reader.toneOf !== undefined) {
    answers.tone = (item) => {
      const view = reader.viewOf(item);
      return view === null ? undefined : reader.toneOf?.(view);
    };
  }

  return answers;
}
