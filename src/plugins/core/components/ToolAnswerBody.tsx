import { useAdwaita, type BadgeVariant, type IconName } from "adwaita-gpuix";
import type { JSX } from "react";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";
import { toolNoteOf } from "../lib/agent/toolPreview";
import {
  toolBodyStack,
  type ToolPaintRow,
  type ToolPaintSection,
  type ToolRowTone,
} from "../lib/ui/toolRowPaint";
import {
  ToolRowList,
  ToolRunning,
  ToolSections,
  ToolStatusNote,
  ToolUnknownResult,
} from "./ToolDataRows";

export interface ToolAnswerBodyProps<View extends { status: string }> {
  item: ToolTranscriptItem;

  view: View | null;

  rows?: readonly ToolPaintRow[];

  sections?: readonly ToolPaintSection[];

  variants?: Readonly<Record<string, BadgeVariant>>;

  sectionVariants?: Readonly<Record<string, BadgeVariant>>;

  pressable?: boolean;

  lead?: JSX.Element | null;

  extra?: JSX.Element | null;

  runningRows?: number;

  error?: string;

  failure?: string;

  tones?: Readonly<Record<string, ToolRowTone>>;
  icons?: Readonly<Record<string, IconName>>;
}

export function ToolAnswerBody<View extends { status: string }>({
  item,
  view,
  rows = [],
  sections = [],
  variants = {},
  sectionVariants,
  pressable = false,
  lead = null,
  extra = null,
  runningRows,
  error = "",
  failure = `${item.name.toLowerCase()} failed`,
  tones = {},
  icons = {},
}: ToolAnswerBodyProps<View>): JSX.Element {
  const t = useAdwaita();

  if (item.status === "running") return <ToolRunning rows={runningRows} />;

  if (view === null)
    return <ToolUnknownResult item={item} tool={item.name.toLowerCase()} />;

  return (
    <div style={toolBodyStack(t)}>
      {lead}

      {rows.length > 0 ? (
        <ToolRowList rows={rows} variants={variants} pressable={pressable} />
      ) : null}

      {sections.length > 0 ? (
        <ToolSections
          sections={sections}
          variants={sectionVariants ?? variants}
          pressable={pressable}
        />
      ) : null}

      {extra}

      <ToolStatusNote
        status={view.status}
        note={toolNoteOf(item, error, failure)}
        tones={tones}
        icons={icons}
      />
    </div>
  );
}
