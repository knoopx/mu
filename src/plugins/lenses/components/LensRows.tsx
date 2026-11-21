import {
  T,
  useAdwaita,
  type AdwaitaTheme,
  type BadgeVariant,
} from "adwaita-gpuix";
import { memo, useMemo, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";

import { formatSize } from "@earendil-works/pi-coding-agent";

import { PrintedOutput } from "../../core/components/ToolPrintedOutput";
import { MutedProse } from "../../core/components/MutedProse";
import { ToolBand } from "../../core/components/ToolBand";
import { FileTreeRows } from "../../core/components/FileTreeRows";
import { GridTable } from "../../core/components/GridTable";
import { answerPlateOf } from "../../core/lib/agent/toolPlate";
import { TestRunRows } from "../../core/components/TestRunRows";
import { ChangeFileRows } from "../../core/components/ChangeFileRows";
import { useProjectTextReader } from "../../core/hooks/useProjectTextReader";
import { ToolCaptionLine } from "../../core/components/ToolCaptionLine";
import { ToolRowList } from "../../core/components/ToolDataRows";
import { PatchDiff } from "../../core/components/PatchDiff";
import { FindingMarks } from "../../core/components/FindingMarks";
import { ZoomImage } from "../../core/components/ZoomImage";
import { patchPreviewOf } from "../../core/lib/agent/patchView";
import {
  MAX_OUTPUT_LINES,
  outputModeFor,
  plainOutputOf,
} from "../../core/lib/ui/toolOutputMode";
import { budgetPrintedParts } from "../lib/printBudget";
import { buildNativeTheme, mutedText } from "../../core/lib/ui/theme";
import {
  HAIRLINE,
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_WIDTH,
  codeLineBox,
  emphasisWeight,
} from "../../core/lib/ui/tokens";
import { previewLineHeight } from "../../core/lib/ui/transcriptLayout";
import {
  toolPlateStack,
  toolToneColor,
  type ToolRowTone,
} from "../../core/lib/ui/toolRowPaint";
import { toolLine } from "../../core/lib/ui/toolRows";
import {
  blockPaints,
  blockStatementOf,
  callAnswerOf,
  cardPaints,
  headerCarries,
  lensOutputOf,
} from "../lib/engine";
import { commandWordsOf } from "../lib/segment";
import { callShapeOf } from "../../core/lib/lenses/call";
import type { AnswerPart, LensBlock } from "../../core/lib/lenses/types";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";

const BADGE_VARIANTS: Readonly<Record<string, BadgeVariant>> = {
  error: "destructive",
  fail: "destructive",
  no: "destructive",
  warning: "warning",
  pending: "warning",
  dir: "secondary",
  ok: "success",
};

const PICTURE_BADGE = 26;

const captionInk = (t: AdwaitaTheme, tone: ToolRowTone | undefined): string =>
  tone === "bad" || tone === "warn" ? toolToneColor(t, tone) : mutedText(t);

const monoStyle = (t: AdwaitaTheme, maxHeight?: number): StyleDesc => ({
  fontFamily: t.type.fontFamilyMono,
  fontSize: t.type.caption,
  lineHeight: maxHeight === undefined ? codeLineBox(t) : previewLineHeight(t),
  color: t.color.text.primary,
  ...(maxHeight === undefined
    ? { flexShrink: 0 }
    : { maxHeight, overflow: "hidden", flexShrink: 0 }),
});

interface PreparedBlock {
  patch?: ReturnType<typeof patchPreviewOf>;
  quoted?: StyleDesc;
}

function prepareBlock(t: AdwaitaTheme, block: LensBlock): PreparedBlock {
  if (block.kind === "patch")
    return {
      patch: patchPreviewOf(block.patch, { fileHeader: block.fileHeader }),
    };
  if (block.kind === "quote")
    return {
      quoted: monoStyle(
        t,
        block.text.split("\n").length * previewLineHeight(t),
      ),
    };
  return {};
}

const LensBlockView = memo(function LensBlockView({
  block,
  index,
}: {
  block: LensBlock;
  index: number;
}): JSX.Element | null {
  const t = useAdwaita();
  const prepared = useMemo(() => prepareBlock(t, block), [t, block]);

  if (!blockPaints(block)) return null;

  if (block.kind === "rows")
    return (
      <ToolRowList
        key={`rows-${String(index)}`}
        rows={block.rows}
        variants={BADGE_VARIANTS}
        pressable={false}
        links={false}
        emphasise={false}
      />
    );

  if (block.kind === "tree")
    return (
      <FileTreeRows
        key={`tree-${String(index)}`}
        entries={block.entries}
        links={false}
      />
    );

  if (block.kind === "grid")
    return (
      <GridTable
        key={`grid-${String(index)}`}
        head={block.head}
        rows={block.rows}
      />
    );

  if (block.kind === "tests") {
    if (block.suites.length === 0) return null;

    return <TestRunRows key={`tests-${String(index)}`} suites={block.suites} />;
  }

  if (block.kind === "changes") {
    if (block.files.length === 0) return null;
    return (
      <ChangeFileRows key={`changes-${String(index)}`} files={block.files} />
    );
  }

  if (block.kind === "patch") {
    const preview = prepared.patch!;
    return (
      <PatchDiff
        key={`patch-${String(index)}`}
        patch={preview.patch}
        rows={preview.rows}
        fileHeader={block.fileHeader}
      />
    );
  }

  if (block.kind === "findings")
    return (
      <FindingMarks
        key={`findings-${String(index)}`}
        marks={block.marks}
        path={block.path}
      />
    );

  if (block.kind === "document")
    return <MutedProse key={`doc-${String(index)}`} source={block.text} />;

  if (block.kind === "quote") {
    const quoted = prepared.quoted!;
    return (
      <code
        key={`quote-${String(index)}`}
        code={block.text}
        {...(block.path === "" ? {} : { path: block.path })}
        theme={buildNativeTheme(t)}
        style={quoted}
      />
    );
  }

  if (block.kind === "picture")
    return (
      <ZoomImage
        key={`picture-${String(index)}`}
        src={block.src}
        title={block.title}
        detail={`${block.mimeType} \u00b7 ${formatSize(block.bytes)}`}
        box={{
          width: PREVIEW_IMAGE_WIDTH,
          height: PREVIEW_IMAGE_HEIGHT,
          borderRadius: t.radius.sm,
          flexShrink: 0,
        }}
        badge={PICTURE_BADGE}
      />
    );

  return (
    <PrintedOutput
      key={`print-${String(index)}`}
      text={block.text}
      mode="code"
    />
  );
});

function AnswerRuleView({
  label,
  style,
}: {
  label: string;
  style?: Partial<StyleDesc>;
}): JSX.Element {
  const t = useAdwaita();
  const hairline = (at: string): JSX.Element => (
    <div
      key={at}
      style={{
        flexGrow: 1,
        flexShrink: 1,
        height: HAIRLINE,
        backgroundColor: t.color.divider.default,
        minWidth: 0,
      }}
    />
  );

  if (label === "")
    return <div style={{ ...toolLine(t), ...style }}>{hairline("rule")}</div>;

  return (
    <div style={{ ...toolLine(t), gap: t.space.sm, ...style }}>
      {hairline("left")}
      <T size="caption" color={mutedText(t)} style={{ flexShrink: 0 }}>
        {label}
      </T>
      {hairline("right")}
    </div>
  );
}

function platePlatesOf(part: AnswerPart, at: number): JSX.Element[][] {
  if (part.kind !== "lens" && part.kind !== "call") return [];

  const groups: { findings: boolean; views: JSX.Element[] }[] = [];
  part.reading.blocks.forEach((block, index) => {
    if (!blockPaints(block)) return;
    const view = (
      <LensBlockView
        key={`block-${String(at)}-${String(index)}`}
        block={block}
        index={index}
      />
    );
    const last = groups[groups.length - 1];

    if (block.kind === "findings" || last === undefined || last.findings) {
      groups.push({ findings: block.kind === "findings", views: [view] });
    } else {
      last.views.push(view);
    }
  });
  return groups.map((group) => group.views);
}

export interface LensRowsProps {
  item: ToolTranscriptItem;
}

export const LensRows = memo(function LensRows({
  item,
}: LensRowsProps): JSX.Element | null {
  // The lens reads a file through the cache, so mounting this row never opens
  // one: a file its answer needs is asked for, and the row paints again once it
  // lands.
  const projectText = useProjectTextReader();

  const call = useMemo(
    () => callShapeOf(item, { readFile: projectText.read }),
    [item, projectText],
  );
  const result = useMemo(() => callAnswerOf(call), [call]);

  if (result === null) return <UnreadLensRow item={item} />;
  return <ReadLensRow item={item} result={result} />;
});

const UnreadLensRow = memo(function UnreadLensRow({
  item,
}: LensRowsProps): JSX.Element | null {
  const t = useAdwaita();
  const plate = answerPlateOf(item);
  const mode = outputModeFor(item);

  const words = useMemo(() => commandWordsOf(item.output), [item.output]);

  if (words.text.trim() === "") return null;
  return (
    <div style={toolPlateStack(t)}>
      <ToolBand tone={plate} style={{ flexShrink: 0 }}>
        <PrintedOutput text={plainOutputOf(words.text)} mode={mode} />
      </ToolBand>
      {words.note === "" ? null : (
        <ToolCaptionLine
          text={words.note}
          color={mutedText(t)}
          flush
          style={{ marginTop: t.space.sm }}
        />
      )}
      {words.status === "" ? null : (
        <ToolCaptionLine
          text={words.status}
          color={toolToneColor(t, "bad")}
          flush
          style={{ marginTop: t.space.sm }}
        />
      )}
    </div>
  );
});

const ReadLensRow = memo(function ReadLensRow({
  item,
  result,
  printedLines,
  captionInHeader = true,
}: {
  item: ToolTranscriptItem;
  result: NonNullable<ReturnType<typeof callAnswerOf>>;
  printedLines?: number;
  captionInHeader?: boolean;
}): JSX.Element | null {
  const t = useAdwaita();
  const plate = answerPlateOf(item);
  const mode = outputModeFor(item);

  const onHeader = captionInHeader && headerCarries(result);
  const column = useMemo(() => {
    const parts =
      printedLines !== undefined
        ? budgetPrintedParts(result.parts, printedLines)
        : result.readBy.length === 0
          ? budgetPrintedParts(result.parts, MAX_OUTPUT_LINES)
          : result.parts;

    if (!cardPaints(result)) return null;

    const column: JSX.Element[] = [];
    const gap = (): Partial<StyleDesc> =>
      column.length === 0 ? {} : { marginTop: t.space.sm };

    parts.forEach((part, index) => {
      if (part.kind === "rule") {
        column.push(
          <AnswerRuleView
            key={`rule-${String(index)}`}
            label={part.label}
            style={gap()}
          />,
        );
        return;
      }

      if (part.kind === "print") {
        if (part.lines.length === 0) return;

        if (part.lines.length === 1) {
          column.push(
            <div
              key={`print-${String(index)}`}
              style={{ ...toolLine(t), ...gap() }}
            >
              <PrintedOutput text={part.lines[0] ?? ""} mode={mode} />
            </div>,
          );
          return;
        }
        column.push(
          <ToolBand
            key={`print-${String(index)}`}
            tone={plate}
            style={{ flexShrink: 0, ...gap() }}
          >
            <PrintedOutput text={part.lines.join("\n")} mode={mode} />
          </ToolBand>,
        );
        return;
      }

      const statement = onHeader ? "" : blockStatementOf(part);
      if (statement !== "") {
        column.push(
          <ToolCaptionLine
            key={`say-${String(index)}`}
            text={statement}
            color={captionInk(t, part.reading.tone)}
            weight={emphasisWeight(t)}
            flush
            style={gap()}
          />,
        );
      }
      const plates = platePlatesOf(part, index);
      if (plates.length === 0) return;
      plates.forEach((band, at) => {
        const style: Partial<StyleDesc> =
          at === 0 && statement === ""
            ? { flexShrink: 0, ...gap() }
            : at === 0
              ? { flexShrink: 0 }
              : { flexShrink: 0, ...gap() };
        column.push(
          <ToolBand
            key={`plate-${String(index)}-${String(at)}`}
            tone={plate}
            style={style}
          >
            {band}
          </ToolBand>,
        );
      });
    });

    if (result.note !== "") {
      column.push(
        <ToolCaptionLine
          key="note"
          text={result.note}
          color={mutedText(t)}
          flush
          style={gap()}
        />,
      );
    }
    if (result.status !== "") {
      column.push(
        <ToolCaptionLine
          key="status"
          text={result.status}
          color={toolToneColor(t, "bad")}
          flush
          style={gap()}
        />,
      );
    }

    return column;
  }, [t, result, onHeader, plate, mode, printedLines]);

  if (column === null) return null;
  return <div style={toolPlateStack(t)}>{column}</div>;
});

export interface PrintedAnswerProps {
  item: ToolTranscriptItem;

  printed: string;

  printedLines: number;
}

export const PrintedAnswer = memo(function PrintedAnswer({
  item,
  printed,
  printedLines,
}: PrintedAnswerProps): JSX.Element | null {
  const result = useMemo(() => lensOutputOf("", printed), [printed]);

  if (result === null || !cardPaints(result)) return null;

  return (
    <ReadLensRow
      item={item}
      result={result}
      printedLines={printedLines}
      captionInHeader={false}
    />
  );
});
