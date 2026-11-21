import { memo, type JSX } from "react";
import { T, useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { toolEllipsis, toolLineFlush, toolText } from "../lib/ui/toolRows";
import {
  toolBodyStack,
  toolIdInk,
  toolToneColor,
} from "../lib/ui/toolRowPaint";
import { mutedText } from "../lib/ui/theme";
import { codeLineBox, monoTextWidth, plainWeight } from "../lib/ui/tokens";
import { findingToneOf, type FindingMark } from "../lib/lenses/findings";
import { MAX_FINDINGS } from "../lib/lenses/budgets";

const findingColumn = (t: AdwaitaTheme): StyleDesc => ({
  ...toolBodyStack(t),
  flexShrink: 0,
});

const monoLine = (t: AdwaitaTheme): StyleDesc => ({
  ...toolIdInk(t),
  fontSize: t.type.caption,
  lineHeight: codeLineBox(t),
  whiteSpace: "nowrap",
  minWidth: 0,
});

function MonoLine({
  text,
  color,
  indent,
}: {
  text: string;
  color: string;
  indent: number;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div
      style={{
        ...toolLineFlush(t),
        ...(indent === 0 ? {} : { paddingLeft: indent }),
      }}
    >
      <T
        size="caption"
        color={color}
        style={{ ...monoLine(t), ...toolEllipsis }}
      >
        {text}
      </T>
    </div>
  );
}

function FindingMarkRow({ mark }: { mark: FindingMark }): JSX.Element {
  const t = useAdwaita();
  const tone = findingToneOf(mark.severity);
  const ink = tone === null ? t.color.text.primary : toolToneColor(t, tone);
  const indent = monoTextWidth(t, mark.start);

  return (
    <div style={findingColumn(t)}>
      {mark.source === "" ? null : (
        <>
          <MonoLine
            text={mark.source}
            color={t.color.text.primary}
            indent={0}
          />
          <MonoLine
            text={"^".repeat(mark.length)}
            color={ink}
            indent={indent}
          />
        </>
      )}
      <div
        style={{
          ...toolLineFlush(t),
          ...(mark.source === "" ? {} : { paddingLeft: indent }),
          minWidth: 0,
        }}
      >
        <T
          size="caption"
          color={ink}
          weight={plainWeight(t)}
          style={{ ...toolText(t), ...toolEllipsis }}
        >
          {mark.message}
        </T>
      </div>
    </div>
  );
}

function PlaceLine({ place }: { place: string }): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={toolLineFlush(t)}>
      <T
        size="caption"
        color={mutedText(t)}
        style={{ ...toolText(t), ...toolEllipsis }}
      >
        {place}
      </T>
    </div>
  );
}

export const FindingMarks = memo(function FindingMarks({
  marks,
  path,
}: {
  marks: readonly FindingMark[];
  path: string;
}): JSX.Element {
  const t = useAdwaita();
  const shown = marks.slice(0, MAX_FINDINGS);

  return (
    <div style={toolBodyStack(t)}>
      {shown.map((mark, index) => (
        <div
          key={`${mark.place}-${mark.code}-${String(index)}`}
          style={findingColumn(t)}
        >
          {mark.file !== "" && mark.file !== path ? (
            <PlaceLine place={mark.place} />
          ) : mark.source === "" ? (
            <PlaceLine place={mark.place} />
          ) : null}
          <FindingMarkRow mark={mark} />
        </div>
      ))}
    </div>
  );
});
