import { OutputBox, T, codePalette, useAdwaita } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { memo, type JSX } from "react";
import { Markdown } from "./Markdown";
import { buildNativeTheme } from "../lib/ui/theme";
import { toolToneColor } from "../lib/ui/toolRowPaint";
import { previewLineHeight } from "../lib/ui/transcriptLayout";
import { languageNamed } from "../lib/languages/source";
import type { SourceLanguage } from "../lib/languages/languages";
import { usePaintedLines } from "../hooks/usePaintedLines";
import type { OutputMode } from "../lib/ui/toolOutputMode";

export interface PrintedOutputProps {
  text: string;
  mode: OutputMode;
  /**
   * These words are a failure the row printed inside an answer that itself
   * answered — a refusal quoted among lines that ran. The red is then the
   * words' own, since nothing around them states it. Words standing on a card
   * that already wears the red of a failure ask for no ink of their own.
   */
  failure?: boolean;
  /**
   * The language the words are written in, when the call that printed them
   * knows one: the file a snippet read, the pipeline a snippet was asked in. A
   * page of source is then read in the colours the log already wears for its
   * source rows; a word naming no grammar leaves them in one ink.
   */
  language?: string;
}

const proseStyle: StyleDesc = { padding: 0, flexShrink: 1, minWidth: 0 };

/** Terminal markup in the words: the command asked for its own colours, so no
 * grammar is asked to second-guess them. */
const ESCAPE = "\u001b";

/**
 * The words a call printed, on the plate the band stood them on: a page of
 * source in the colours its language wears, everything else in one ink.
 *
 * A run that failed reads best in the ink the log writes in: the card it
 * stands on already wears the red, and the words only have to be read. The
 * failure prop is the other case, a refusal quoted among lines that did
 * run, where no card around the words says what they are.
 */
export const PrintedOutput = memo(function PrintedOutput({
  text,
  mode,
  failure = false,
  language = "",
}: PrintedOutputProps): JSX.Element {
  const t = useAdwaita();
  if (mode === "markdown") {
    return (
      <Markdown
        source={text}
        theme={buildNativeTheme(t)}
        style={proseStyle}
      />
    );
  }
  const named = languageNamed(language);
  if (named !== null && !text.includes(ESCAPE)) {
    return (
      <PaintedOutput
        text={text}
        language={named}
        {...(failure ? { failure: true } : {})}
      />
    );
  }
  return (
    <OutputBox
      text={text}
      padding={0}
      {...(failure ? { color: toolToneColor(t, "bad") } : {})}
      style={{ backgroundColor: "transparent", flexShrink: 1 }}
    />
  );
});

/**
 * A page of source: one row for every line the program printed, and inside a
 * row one run for every thing the language sees. A line wider than the plate
 * is cut at its edge, the way the plain plate cuts it and the way a terminal
 * cuts it off.
 *
 * While the colours are still being read the words stand in the plain plate,
 * so a plate never shows nothing.
 */
function PaintedOutput({
  text,
  language,
  failure = false,
}: {
  text: string;
  language: SourceLanguage;
  failure?: boolean;
}): JSX.Element {
  const t = useAdwaita();
  const lines = usePaintedLines(text, language);
  if (lines === null) {
    return (
      <OutputBox
        text={text}
        padding={0}
        {...(failure ? { color: toolToneColor(t, "bad") } : {})}
        style={{ backgroundColor: "transparent", flexShrink: 1 }}
      />
    );
  }
  const palette = codePalette(t);
  const lineHeight = previewLineHeight(t);
  const ink = failure ? toolToneColor(t, "bad") : t.color.text.primary;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        minWidth: 0,
        flexShrink: 1,
      }}
    >
      {lines.map((runs, line) => (
        <div
          key={line}
          style={{
            display: "flex",
            flexDirection: "row",
            minHeight: lineHeight,
            minWidth: 0,
            flexShrink: 1,
            overflow: "hidden",
          }}
        >
          {runs.map((run, at) => (
            <T
              key={at}
              size="caption"
              color={run.kind === "plain" ? ink : palette[run.kind]}
              style={{
                fontFamily: t.type.fontFamilyMono,
                whiteSpace: "nowrap",
                lineHeight,
                flexShrink: at === runs.length - 1 ? 1 : 0,
                minWidth: 0,
              }}
            >
              {run.text}
            </T>
          ))}
        </div>
      ))}
    </div>
  );
}
