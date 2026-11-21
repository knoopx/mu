import { Icon, T, useAdwaita, type AdwaitaTheme, type IconName } from "adwaita-gpuix";
import { memo, useMemo, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import { GridTable } from "../../components/GridTable";
import { PrintedOutput } from "../../components/ToolPrintedOutput";
import { ToolBand } from "../../components/ToolBand";
import { ToolCaptionLine } from "../../components/ToolCaptionLine";
import {
  ToolRunning,
  ToolStatusNote,
  ToolUnknownResult,
} from "../../components/ToolDataRows";
import type { ToolTranscriptItem } from "../../lib/agent/transcriptState";
import { toolNoteOf } from "../../lib/agent/toolPreview";
import {
  previewLineHeight,
  type ToolBandTone,
} from "../../lib/ui/transcriptLayout";
import { mutedText } from "../../lib/ui/theme";
import {
  toolPlateStack,
  toolToneColor,
  type ToolRowTone,
} from "../../lib/ui/toolRowPaint";
import { toolEllipsis } from "../../lib/ui/toolRows";
import { glyphForText } from "../../lib/ui/tokens";
import { countLabel } from "../../lib/utils/measures";
import {
  NU_REFUSAL_NOTE,
  NU_SNIPPET_LANGUAGE,
  NU_SNIPPET_LINES,
  NU_STAGES_DRAWN,
} from "../constants";
import { nuSnippetOf, nuViewOf } from "../lib/view";
import type { NuFigure, NuStage } from "../types";

// A nu band stands the way the codemode band and a shell line stand: the words
// the call was asked in on one plate, what came back on another, and while the
// pipeline still runs the stages it reached on a third. All three are drawn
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

/** One plate of the band, and the quiet lines printed under it. */
interface NuCard {
  key: "snippet" | "stages" | "answer" | "refusal";
  tone?: ToolBandTone;
  body: JSX.Element;
  notes: (JSX.Element | null)[];
}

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

/** What one finished stage answered with, in the fewest figures that say it. */
function stageAnswerOf(stage: NuStage): string {
  const value =
    stage.rows > 0
      ? `${countLabel(stage.rows)} ${stage.rows === 1 ? "row" : "rows"}`
      : stage.kind;
  const steps = `${String(stage.steps)} steps`;
  return value === "" ? steps : `${value} · ${steps}`;
}

/** One stage that finished, and what it answered with. The ledger of these is
 * what streams while a pipeline runs, and it is the trail a snippet that
 * stopped short leaves behind. */
function StageLine({ stage }: { stage: NuStage }): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={stageLine(t)}>
      <Icon
        name="check"
        size={glyphForText(t.type.caption)}
        color={toolToneColor(t, "ok")}
      />
      <T
        size="caption"
        color={t.color.text.primary}
        style={{ ...stageWords(t), flexShrink: 1, minWidth: 0, ...toolEllipsis }}
      >
        {stage.text}
      </T>
      <div style={stageFill} />
      <T
        size="caption"
        color={mutedText(t)}
        style={{ ...stageWords(t), flexShrink: 0 }}
      >
        {stageAnswerOf(stage)}
      </T>
    </div>
  );
}

function QuietLine({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text === "") return null;
  return <ToolCaptionLine color={mutedText(t)} text={text} />;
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

  const stages = figure?.stages ?? [];
  const cells = figure?.cells ?? [];
  const text = figure?.text ?? "";
  const cards: NuCard[] = [];

  if (snippet.trim() !== "")
    cards.push({
      key: "snippet",
      body: <SnippetSource code={snippet} />,
      notes: [],
    });

  // The stage ledger is the progress of a run: it grows while the snippet runs,
  // and a snippet that stopped short keeps the trail it made. A clean answer
  // leaves it out, because the snippet card already holds the same words.
  if (stages.length > 0 && (running || failed)) {
    const earlier = Math.max(0, stages.length - NU_STAGES_DRAWN);
    cards.push({
      key: "stages",
      body: (
        <div style={stageColumn(t)}>
          {stages.slice(earlier).map((stage, at) => (
            <StageLine key={`stage-${String(at)}`} stage={stage} />
          ))}
        </div>
      ),
      notes: [
        <QuietLine
          key="stages-earlier"
          text={
            earlier > 0
              ? `${countLabel(earlier)} earlier ${earlier === 1 ? "stage" : "stages"}`
              : ""
          }
        />,
      ],
    });
  }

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
          <GridTable head={figure?.head ?? []} rows={cells} />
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

  const blocks: JSX.Element[] = [];
  cards.forEach((card, at) => {
    blocks.push(
      <ToolBand key={card.key} tone={card.tone} style={cardPlate(t, at === 0)}>
        {card.body}
      </ToolBand>,
    );
    for (const note of card.notes) if (note !== null) blocks.push(note);
  });

  return (
    <div style={toolPlateStack(t)}>
      {blocks}
      {refusal === null ? (
        <ToolStatusNote
          status={figure?.status ?? "ok"}
          note={toolNoteOf(item, figure?.error ?? "", NU_REFUSAL_NOTE)}
          tones={STATUS_TONES}
          icons={STATUS_ICONS}
        />
      ) : null}
      <QuietLine text={tookOf(item)} />
    </div>
  );
});

/** The plates stand one under the next, the way the codemode band spaces its
 * script, its call lines and its output. */
const cardPlate = (t: AdwaitaTheme, first: boolean): Partial<StyleDesc> => ({
  flexShrink: 0,
  marginTop: first ? 0 : t.space.sm,
});

const stageColumn = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  gap: 0,
  minWidth: 0,
  flexShrink: 1,
});

const stageLine = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.xs,
  minHeight: previewLineHeight(t),
  minWidth: 0,
  flexShrink: 0,
});

/** The words of a stage and its figures: both mono, and neither onto a second
 * line — a squeezed stage line loses characters, not legibility. */
const stageWords = (t: AdwaitaTheme): Partial<StyleDesc> => ({
  fontFamily: t.type.fontFamilyMono,
  whiteSpace: "nowrap",
});

const stageFill: StyleDesc = { flexGrow: 1, flexShrink: 0, minWidth: 0 };
