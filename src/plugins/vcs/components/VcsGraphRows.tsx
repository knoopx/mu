import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import {
  GraphGutter,
  T,
  useAdwaita,
  type AdwaitaTheme,
  type IconName,
} from "adwaita-gpuix";

import { ToolStatusNote } from "../../core/components/ToolDataRows";
import { chipGroup } from "../../core/lib/ui/chips";
import { mutedText, rowHoverFill } from "../../core/lib/ui/theme";
import { toolEllipsis, toolGapColumn } from "../../core/lib/ui/toolRows";
import type { ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import {
  MARK_HANG,
  ROW_HEIGHT,
  emphasisWeight,
  idColumn,
  monoTextWidth,
} from "../../core/lib/ui/tokens";
import { BookmarkChip } from "./BookmarkChip";
import type { LaneRowSpec, LaneRows } from "../lib/graphRows";
import { bookmarkMark } from "../lib/rowText";
import type { VcsToolView } from "../types";

const GRAPH_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  "empty-selected": "warn",
  binary: "warn",
};

const GRAPH_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  "empty-selected": "warning",
  binary: "warning",
};

const graphRow = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.sm,
  height: ROW_HEIGHT,
  minHeight: ROW_HEIGHT,
  flexShrink: 0,
  marginLeft: -MARK_HANG,
  marginRight: -t.space.sm,
  paddingLeft: MARK_HANG,
  paddingRight: t.space.sm,
  borderRadius: t.radius.sm,
  hover: { backgroundColor: rowHoverFill(t) },
});

const graphColumn = (): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  gap: 0,
  flexShrink: 0,
  minWidth: 0,
});

const labelCell: StyleDesc = {
  flexGrow: 1,
  flexShrink: 1,
  minWidth: 0,
  ...toolEllipsis,
};

const figureCell = (
  width: number,
  t: AdwaitaTheme,
  align: "start" | "end" = "end",
): StyleDesc => ({
  width,
  flexShrink: 0,
  fontFamily: t.type.fontFamilyMono,
  fontSize: t.type.micro,
  color: mutedText(t),
  textAlign: align === "end" ? "right" : "left",
  ...toolEllipsis,
});

function graphColumnsOf(
  specs: readonly LaneRowSpec[],
  t: AdwaitaTheme,
): {
  id: number;
  author: number;
  when: number;
  position: number;
} {
  let idChars = 0;
  let authorChars = 0;
  let whenChars = 0;
  let positionChars = 0;
  for (const spec of specs) {
    idChars = Math.max(idChars, spec.id.length);
    authorChars = Math.max(authorChars, spec.author.length);
    whenChars = Math.max(whenChars, spec.when.length);
    positionChars = Math.max(positionChars, spec.position.length);
  }
  return {
    id: idColumn(t, idChars),
    author: authorChars === 0 ? 0 : monoTextWidth(t, authorChars, t.type.micro),
    when: whenChars === 0 ? 0 : monoTextWidth(t, whenChars, t.type.micro),
    position:
      positionChars === 0 ? 0 : monoTextWidth(t, positionChars, t.type.micro),
  };
}

function NameChip({ names }: { names: readonly string[] }): JSX.Element | null {
  const t = useAdwaita();
  const mark = bookmarkMark(names);
  if (mark === "") return null;
  return (
    <div style={chipGroup(t)}>
      <BookmarkChip name={mark} />
    </div>
  );
}

function GraphRow({
  spec,
  laneCount,
  columns,
}: {
  spec: LaneRowSpec;
  laneCount: number;
  columns: {
    id: number;
    author: number;
    when: number;
    position: number;
  };
}): JSX.Element {
  const t = useAdwaita();
  const label = spec.label === "" ? "—" : spec.label;

  return (
    <div style={graphRow(t)}>
      <GraphGutter
        node={spec.node}
        prev={spec.prev}
        laneCount={laneCount}
        selected={false}
        dotStroke={spec.picked ? t.color.accent.base : undefined}
      />
      <T
        size="caption"
        color={mutedText(t)}
        style={{
          width: columns.id,
          flexShrink: 0,
          fontFamily: t.type.fontFamilyMono,
          ...toolEllipsis,
        }}
      >
        {spec.id}
      </T>
      <T
        size="caption"
        color={spec.quiet ? mutedText(t) : t.color.text.primary}
        weight={spec.quiet ? undefined : emphasisWeight(t)}
        style={labelCell}
      >
        {label}
      </T>
      <NameChip names={spec.names} />
      {columns.author === 0 ? null : (
        <div style={figureCell(columns.author, t, "start")}>{spec.author}</div>
      )}
      {columns.when === 0 ? null : (
        <div style={figureCell(columns.when, t)}>{spec.when}</div>
      )}
      {columns.position === 0 ? null : (
        <div style={figureCell(columns.position, t)}>{spec.position}</div>
      )}
    </div>
  );
}

export interface VcsGraphRowsProps {
  view: VcsToolView;
  lanes: LaneRows;
}

export function VcsGraphRows({ view, lanes }: VcsGraphRowsProps): JSX.Element {
  const t = useAdwaita();
  const columns = graphColumnsOf(lanes.specs, t);

  return (
    <div style={toolGapColumn(t)}>
      <div style={graphColumn()}>
        {lanes.specs.map((spec) => (
          <GraphRow
            key={spec.key}
            spec={spec}
            laneCount={lanes.laneCount}
            columns={columns}
          />
        ))}
      </div>
      <ToolStatusNote
        status={view.status}
        note={view.note}
        tones={GRAPH_STATUS_TONES}
        icons={GRAPH_STATUS_ICONS}
      />
    </div>
  );
}
