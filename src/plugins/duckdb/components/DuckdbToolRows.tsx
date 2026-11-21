import { useAdwaita, type IconName } from "adwaita-gpuix";
import type { JSX } from "react";

import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import { ToolCaptionLine } from "../../core/components/ToolCaptionLine";
import {
  errorLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import { clipText } from "../../core/lib/agent/toolText";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import {
  toolBodyStack,
  type ToolRowTone,
} from "../../core/lib/ui/toolRowPaint";
import { buildNativeTheme, mutedText } from "../../core/lib/ui/theme";
import { codeLineBox } from "../../core/lib/ui/tokens";
import { DUCKDB_COMMAND } from "../constants";
import type { QueryFigure } from "../types";
import {
  isDuckdbCommand,
  duckdbChipsOf,
  duckdbGridOf,
  duckdbViewOf,
} from "../lib/view";

export { isDuckdbCommand };

const WORDS: ToolPreviewVocabulary = {
  running: { [DUCKDB_COMMAND]: "running the statement" },
  runningDefault: "talking to the database",
  clean: ["empty"],
  empty: { [DUCKDB_COMMAND]: "the statement ran and matched no rows" },
  emptyDefault: "the statement answered with nothing",
  stated: {
    done: "the statement ran and returned no rows",
    unsupported: "the database engine cannot run on this machine",
  },
};

const STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "neutral",
  done: "ok",
};

const STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "search",
  done: "check",
};

const statementOf = (sql: string): string =>
  clipText(sql.replace(/\s+/g, " ").trim(), 72);

const rowsFigureOf = (count: number): string =>
  `${String(count)} ${count === 1 ? "row" : "rows"}`;

function scopeOf(_tool: string, figure: QueryFigure | null): string {
  if (figure === null) return "";
  if (figure.status === "failed" || figure.status === "unsupported")
    return errorLineOf(figure.error);

  const counts = `${rowsFigureOf(figure.rowCount)} · ${String(figure.elapsedMs)} ms`;
  const statement = statementOf(figure.sql);
  return statement === "" ? counts : `${statement} · ${counts}`;
}

function ResultGrid({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text.trim() === "") return null;

  return (
    <div style={toolBodyStack(t)}>
      <code
        code={text}
        theme={buildNativeTheme(t)}
        style={{
          fontFamily: t.type.fontFamilyMono,
          fontSize: t.type.caption,
          lineHeight: codeLineBox(t),
          color: t.color.text.primary,
          flexShrink: 0,
        }}
      />
    </div>
  );
}

export interface DuckdbToolRowsProps {
  item: ToolTranscriptItem;
}

export function DuckdbToolRows({ item }: DuckdbToolRowsProps): JSX.Element {
  const figure = duckdbViewOf(item.details);

  return (
    <ToolAnswerBody
      item={item}
      view={figure}
      extra={
        figure === null ? null : <ResultGrid text={duckdbGridOf(figure)} />
      }
      error={figure?.error ?? ""}
      failure="the statement did not run"
      tones={STATUS_TONES}
      icons={STATUS_ICONS}
    />
  );
}

export const duckdbPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(item, duckdbViewOf(item.details), WORDS, scopeOf);

export const duckdbChipsFor = (item: ToolTranscriptItem) => {
  const figure = duckdbViewOf(item.details);
  return figure === null ? [] : duckdbChipsOf(figure);
};
