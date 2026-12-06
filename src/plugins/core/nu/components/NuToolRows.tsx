import { Icon, T, useAdwaita, type IconName } from "adwaita-gpuix";
import { memo, useMemo, type JSX } from "react";
import { GridTable } from "../../components/GridTable";
import { PrintedOutput } from "../../components/ToolPrintedOutput";
import { QuietLine, ToolCardStack, type ToolCard } from "../../components/ToolCardStack";
import {
  ToolRunning,
  ToolStatusNote,
  ToolUnknownResult,
} from "../../components/ToolDataRows";
import type { ToolTranscriptItem } from "../../lib/agent/transcriptState";
import { toolNoteOf } from "../../lib/agent/toolPreview";
import {
  previewLineHeight,
} from "../../lib/ui/transcriptLayout";
import { type ToolRowTone } from "../../lib/ui/toolRowPaint";
import { countLabel } from "../../lib/utils/measures";
import {
  NU_REFUSAL_NOTE,
  NU_SNIPPET_LANGUAGE,
  NU_SNIPPET_LINES,
} from "../constants";
import { nuSnippetOf, nuViewOf } from "../lib/view";
import type { NuFigure } from "../types";

// A nu band stands the way the codemode band and a shell line stand: the words
// the call was asked in on one plate, what came back on another. Both are drawn
// before a run ends and stay drawn after it, so the log shows a call arriving,
// answering, and answering — never a skeleton standing in for an answer.

const STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "neutral",
  ok: "ok",
  failed: "bad",
};

const STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "terminal",
  ok: "check",
  failed: "dialog-warning",
};

/** The pipeline, in the face a program answer is printed in. The words ride
 * with the call, so this card stands while the model is still writing them,
 * while the run goes on, and after the run ends. */
function SnippetSource({ code }: { code: string }): JSX.Element {
  const t = useAdwaita();
  const lineHeight = previewLineHeight(t);
  return (
    <div
      style={{
        maxHeight: NU_SNIPPET_LINES * lineHeight,
        overflow: "hidden",
        flexShrink: 0,
        minWidth: 0,
      }}
    >
      <PrintedOutput
        text={code}
        mode="code"
        language={NU_SNIPPET_LANGUAGE}
      />
    </div>
  );
}

/** A value with no columns: a number, a word, a bool, a page of text. It is
 * printed by the same component that prints a shell run answer, so no tool
 * draws program text its own way. */
function ValueText({
  text,
  language = "",
}: {
  text: string;
  language?: string;
}): JSX.Element {
  return <PrintedOutput text={text} mode="code" language={language} />;
}

/** The rows the band left out of a grid, so a reader knows the value runs
 * longer than what stands here. */
function moreNote(figure: NuFigure): string {
  const left = figure.rows - figure.shown;
  if (left <= 0) return "";
  return `${countLabel(left)} more ${left === 1 ? "row" : "rows"} not drawn`;
}

/** How long the call stood, said the way the codemode band says it under its
 * plates. A call that is still running has no end to measure against. */
function tookOf(item: ToolTranscriptItem): string {
  const { startTs, endTs } = item;
  if (startTs === undefined || endTs === undefined) return "";
  const ms = Math.max(0, endTs - startTs);
  if (ms < 1_000) return `${String(Math.round(ms))}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60))}m ${String(whole % 60)}s`;
}

export interface NuToolRowsProps {
  item: ToolTranscriptItem;
}

export const NuToolRows = memo(function NuToolRows({
  item,
}: NuToolRowsProps): JSX.Element {
  const t = useAdwaita();
  const { figure, snippet } = useMemo(
    () => ({ figure: nuViewOf(item.details), snippet: nuSnippetOf(item) }),
    [item],
  );
  const running = item.status === "running";
  const failed = item.status === "error";
  if (!running && figure === null)
    return <ToolUnknownResult item={item} tool={item.name.toLowerCase()} />;

  const cells = figure?.cells ?? [];
  const text = figure?.text ?? "";
  const cards: ToolCard[] = [];

  if (snippet.trim() !== "")
    cards.push({
      key: "snippet",
      body: <SnippetSource code={snippet} />,
      notes: [],
    });

  // A snippet that never ran answers with why it did not, and that reason
  // stands on a card of its own: the card wears the red of a failure, and the
  // words on it stay in the ink the log writes in.
  const refusal =
    figure?.status === "failed" && figure.error !== "" ? figure.error : null;
  if (refusal !== null)
    cards.push({
      key: "refusal",
      tone: "failure",
      body: <ValueText text={refusal} />,
      notes: [],
    });

  if (cells.length > 0 || text !== "")
    cards.push({
      key: "answer",
      tone: failed ? "failure" : "answer",
      body:
        cells.length > 0 ? (
          <GridTable
            head={figure?.head ?? []}
            rows={cells}
            card
            index={figure?.index ?? false}
            header={figure?.header ?? true}
          />
        ) : (
          <ValueText text={text} language={figure?.source ?? ""} />
        ),
      notes: [
        figure === null ? null : (
          <QuietLine key="answer-more" text={moreNote(figure)} />
        ),
      ],
    });

  // Neither the words nor an answer has arrived yet, so hold the place a run
  // fills rather than printing a band of nothing.
  if (cards.length === 0) return <ToolRunning rows={2} />;

  const tail = (
    <>
      {refusal === null ? (
        <ToolStatusNote
          status={figure?.status ?? "ok"}
          note={toolNoteOf(item, figure?.error ?? "", NU_REFUSAL_NOTE)}
          tones={STATUS_TONES}
          icons={STATUS_ICONS}
        />
      ) : null}
      <QuietLine text={tookOf(item)} />
    </>
  );

  return <ToolCardStack cards={cards} tail={tail} />;
});
