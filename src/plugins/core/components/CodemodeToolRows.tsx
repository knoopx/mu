import {
  Icon,
  OutputBox,
  T,
  codePalette,
  useAdwaita,
  type AdwaitaTheme,
  type IconName,
} from "adwaita-gpuix";
import { memo, useMemo, type JSX } from "react";
import { useWindowSize, type StyleDesc } from "@gpuix/react";
import { formatSize } from "@earendil-works/pi-coding-agent";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";
import type { PrintedAnswerSurface } from "../lib/plugin/manifest";
import { printedAnswerOf } from "../lib/plugin/surfaces";
import { ToolBand } from "./ToolBand";
import { ZoomImage } from "./ZoomImage";
import { ToolCaptionLine } from "./ToolCaptionLine";
import { codemodeArgsOf } from "../lib/codemode/args";
import type { CodemodeCallLine, CodemodeView } from "../lib/codemode/toolView";
import {
  MAX_SCRIPT_OUTPUT_LINES,
  codemodeAnswerOf,
  codemodeBlockOf,
  codemodeTookOf,
} from "../lib/codemode/answer";

import { codemodeBandOf, codemodeViewOf } from "../lib/codemode/toolView";
import {
  CODEMODE_TOOL,
  MAX_SCRIPT_LINES,
  codemodeScriptOf,
} from "../lib/codemode/script";
import { codemodePictureOf } from "../lib/codemode/picture";
import { buildNativeTheme, mutedText } from "../lib/ui/theme";
import {
  previewLineHeight,
  type ToolBandTone,
} from "../lib/ui/transcriptLayout";
import {
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_WIDTH,
  emphasisWeight,
  glyphForText,
  monoTextWidth,
} from "../lib/ui/tokens";
import {
  toolPlateStack,
  toolToneColor,
  type ToolRowTone,
} from "../lib/ui/toolRowPaint";
import { toolColumn, toolEllipsis, toolText } from "../lib/ui/toolRows";

export function isCodemodeTool(name: string): boolean {
  return name.toLowerCase() === CODEMODE_TOOL;
}

const CALL_MARKS: Readonly<
  Record<
    CodemodeCallLine["status"],
    { glyph?: string; icon?: IconName; tone: ToolRowTone }
  >
> = {
  running: { glyph: "…", tone: "warn" },
  ok: { icon: "check", tone: "ok" },
  error: { icon: "close", tone: "bad" },
  cancelled: { icon: "cancel", tone: "neutral" },
};

export interface CodemodeToolRowsProps {
  item: ToolTranscriptItem;

  answers: readonly PrintedAnswerSurface[];
}

const SCRIPT_LANGUAGE = "codemode.js";

const TIME_ICON = "schedule";

/** The picture stands in the log's preview tile, so it wears the tile's badge. */
const PICTURE_BADGE = 26;

function ScriptSource({ code }: { code: string }): JSX.Element {
  const t = useAdwaita();
  const lineHeight = previewLineHeight(t);

  return (
    <code
      code={code}
      path={SCRIPT_LANGUAGE}
      theme={buildNativeTheme(t)}
      style={{
        maxHeight: MAX_SCRIPT_LINES * lineHeight,
        overflow: "hidden",
        flexShrink: 0,
        minWidth: 0,
        fontFamily: t.type.fontFamilyMono,
        fontSize: t.type.caption,
        lineHeight,
        color: t.color.text.primary,
      }}
    />
  );
}

function CallMark({
  status,
}: {
  status: CodemodeCallLine["status"];
}): JSX.Element {
  const t = useAdwaita();
  const mark = CALL_MARKS[status];
  const color = toolToneColor(t, mark.tone);

  return (
    <div style={callMark(t)}>
      {mark.glyph === undefined ? (
        <Icon
          name={mark.icon ?? "check"}
          size={glyphForText(t.type.caption)}
          color={color}
        />
      ) : (
        <T
          size="caption"
          color={color}
          style={{ fontFamily: t.type.fontFamilyMono, lineHeight: 1 }}
        >
          {mark.glyph}
        </T>
      )}
    </div>
  );
}

function CallArgs({ args }: { args: string }): JSX.Element {
  const t = useAdwaita();
  const palette = codePalette(t);
  const runs = codemodeArgsOf(args);
  const lineHeight = previewLineHeight(t);

  return (
    <div style={callArgs(t)}>
      {runs.map((run, at) => (
        <T
          key={at}
          size="caption"
          color={run.kind === "plain" ? mutedText(t) : palette[run.kind]}
          style={{
            fontFamily: t.type.fontFamilyMono,
            whiteSpace: "nowrap",
            lineHeight,

            flexShrink: at === runs.length - 1 ? 1 : 0,
            minWidth: 0,
            ...(at === runs.length - 1 ? toolEllipsis : {}),
          }}
        >
          {run.text}
        </T>
      ))}
    </div>
  );
}

function CallTime({
  duration,
  chars,
}: {
  duration: string;
  chars: number;
}): JSX.Element {
  const t = useAdwaita();

  return (
    <div style={callTime(t)}>
      <Icon
        name={TIME_ICON}
        size={glyphForText(t.type.caption)}
        color={mutedText(t)}
      />
      <T
        size="caption"
        align="right"
        color={mutedText(t)}
        style={{
          ...monoRun(t),
          flexShrink: 0,
          width: monoTextWidth(t, chars),
        }}
      >
        {duration}
      </T>
    </div>
  );
}

function CallLine({
  call,
  durationChars,
}: {
  call: CodemodeCallLine;
  durationChars: number;
}): JSX.Element {
  const t = useAdwaita();

  return (
    <>
      <div style={callLine(t)}>
        <CallMark status={call.status} />
        <T
          size="caption"
          color={t.color.text.primary}
          weight={emphasisWeight(t)}
          style={{ ...monoRun(t), flexShrink: 0 }}
        >
          {call.name}
        </T>
        {call.args === "" ? null : <CallArgs args={call.args} />}
        <div style={callFill(t)} />
        {call.cost === "" ? null : (
          <T
            size="caption"
            color={mutedText(t)}
            style={{ ...monoRun(t), flexShrink: 0 }}
          >
            {call.cost}
          </T>
        )}
        {call.duration === "" ? null : (
          <CallTime duration={call.duration} chars={durationChars} />
        )}
      </div>
      {call.error === "" ? null : (
        <T
          size="caption"
          color={toolToneColor(t, "bad")}
          style={{ ...callError(t), ...toolEllipsis }}
        >
          {call.error}
        </T>
      )}
    </>
  );
}

function QuietLine({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text === "") return null;
  return <ToolCaptionLine color={mutedText(t)} text={text} />;
}

export const CodemodeToolRows = memo(function CodemodeToolRows({
  item,
  answers,
}: CodemodeToolRowsProps): JSX.Element {
  const t = useAdwaita();

  const band = codemodeBandOf(useWindowSize()?.width, t);

  const { view, script, output, picture, took, read } = useMemo(() => {
    const answer = codemodeAnswerOf(item.output);
    return {
      view: codemodeViewOf(item, { theme: t, band }) as CodemodeView,
      script: codemodeBlockOf(codemodeScriptOf(item), MAX_SCRIPT_LINES),

      output: codemodeBlockOf(answer.body, MAX_SCRIPT_OUTPUT_LINES),
      picture: codemodePictureOf(item, answer.body),
      took: codemodeTookOf(answer.tookMs),
      read:
        item.status === "error"
          ? null
          : printedAnswerOf(
              answers,
              item,
              answer.body,
              MAX_SCRIPT_OUTPUT_LINES,
            ),
    };
  }, [item, t, band, answers]);

  const hasScript = script.text.trim() !== "";
  const hasCalls = view.calls.length > 0;

  const hasOutput = output.text !== "";
  const hasPicture = picture !== null;

  const failed = item.status === "error";

  const cards: CodemodeCard[] = [];
  if (hasScript)
    cards.push({
      key: "script",
      body: <ScriptSource code={script.text} />,
      notes: [],
    });
  if (hasCalls)
    cards.push({
      key: "calls",
      body: (
        <div style={toolColumn(t)}>
          {view.calls.map((call, index) => (
            <CallLine
              key={`${call.name}-${String(index)}`}
              call={call}
              durationChars={view.durationChars}
            />
          ))}
        </div>
      ),
      notes: [<QuietLine key="calls-cost" text={view.cost} />],
    });
  const outputNotes = [
    <QuietLine
      key="output-file"
      text={
        view.fullOutputPath === "" ? "" : `Full output: ${view.fullOutputPath}`
      }
    />,
  ];

  if (hasOutput && read !== null)
    cards.push({ key: "output", column: true, body: read, notes: outputNotes });
  else if (hasOutput)
    cards.push({
      key: "output",
      tone: failed ? "failure" : "answer",
      body: (
        <OutputBox
          text={output.text}
          padding={0}
          color={failed ? toolToneColor(t, "bad") : undefined}
          style={{ backgroundColor: "transparent" }}
        />
      ),
      notes: outputNotes,
    });

  // pi puts the picture after the text it showed, and names the file it saved
  // the bytes to in that text, so the picture answers the line above it.
  if (hasPicture && picture !== null)
    cards.push({
      key: "picture",
      body: (
        <ZoomImage
          src={picture.src}
          title={picture.title}
          detail={`${picture.mimeType} \u00b7 ${formatSize(picture.bytes)}`}
          box={{
            width: PREVIEW_IMAGE_WIDTH,
            height: PREVIEW_IMAGE_HEIGHT,
            borderRadius: t.radius.sm,
            flexShrink: 0,
          }}
          badge={PICTURE_BADGE}
        />
      ),
      notes: [],
    });

  const blocks: JSX.Element[] = [];
  cards.forEach((card, index) => {
    blocks.push(
      card.column === true ? (
        <div key={card.key} style={cardBand(t, index === 0)}>
          {card.body}
        </div>
      ) : (
        <ToolBand
          key={card.key}
          tone={card.tone}
          style={cardBand(t, index === 0)}
        >
          {card.body}
        </ToolBand>
      ),
    );
    for (const note of card.notes) if (note !== null) blocks.push(note);
  });

  return (
    <div style={toolPlateStack(t)}>
      {blocks}
      <QuietLine text={took} />
    </div>
  );
});

const cardBand = (t: AdwaitaTheme, first: boolean): Partial<StyleDesc> => ({
  flexShrink: 0,
  marginTop: first ? 0 : t.space.sm,
});

interface CodemodeCard {
  key: "script" | "calls" | "output" | "picture";

  tone?: ToolBandTone;

  column?: boolean;

  body: JSX.Element;

  notes: (JSX.Element | null)[];
}

/** A call line's mono runs: a name, a bill, a duration. None of them ever
 *  breaks onto a second line — a squeezed line loses payload characters, not a
 *  figure's legibility. */
const monoRun = (t: AdwaitaTheme): Partial<StyleDesc> => ({
  fontFamily: t.type.fontFamilyMono,
  whiteSpace: "nowrap",
});

const callMark = (t: AdwaitaTheme): StyleDesc => ({
  width: glyphForText(t.type.caption) + t.space.xs,
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  flexShrink: 0,
  pointerEvents: "none",
});

const callArgs = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  flexShrink: 1,
  minWidth: 0,
});

const callFill = (t: AdwaitaTheme): StyleDesc => ({
  flexGrow: 1,
  flexShrink: 0,
  minWidth: 0,
});

const callTime = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.xs,
  flexShrink: 0,
});

const callLine = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.xs,
  minHeight: previewLineHeight(t),
  minWidth: 0,
  flexShrink: 0,
  ...toolText(t),
});

const callError = (t: AdwaitaTheme): StyleDesc => ({
  ...toolText(t),
  paddingLeft: monoTextWidth(t, 4),
  minHeight: previewLineHeight(t),
  fontFamily: t.type.fontFamilyMono,
  flexShrink: 0,
  minWidth: 0,
});
