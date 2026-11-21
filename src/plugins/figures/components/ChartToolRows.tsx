import type { JSX } from "react";
import {
  Chart as AdwaitaChart,
  ChartLegend,
  useAdwaita,
  type BadgeVariant,
  type IconName,
} from "adwaita-gpuix";

import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import {
  ToolRowList,
  ToolRunning,
  ToolStatusNote,
  ToolUnknownResult,
} from "../../core/components/ToolDataRows";
import { counted } from "../../core/lib/agent/toolText";
import {
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import {
  toolBodyStack,
  type ToolPaintRow,
  type ToolRowCell,
  type ToolRowTone,
} from "../../core/lib/ui/toolRowPaint";
import { CHART_RENDER_TOOL, MAX_READOUT_POINTS } from "../constants";
import { legendOf, plotColor, plotDataOf, seriesColors } from "../lib/plot";
import { axisCell, chartFailureLine, chartToolViewOf } from "../lib/toolView";
import type { ChartToolView } from "../lib/toolView";

const RUNNING_TEXT: Record<string, string> = {
  [CHART_RENDER_TOOL]: "plotting the figures",
};

const EMPTY_TEXT: Record<string, string> = {
  [CHART_RENDER_TOOL]: "nothing to plot",
};

const CHART_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "plotting the figures",
  clean: ["empty"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing to plot",
  stated: {},
};

const CHART_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  invalid: "bad",
  empty: "warn",
};

const CHART_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  invalid: "error",
  empty: "warning",
};

const CHART_BADGE_VARIANTS: Readonly<Record<string, BadgeVariant>> = {
  invalid: "destructive",
};

export function isChartCommand(name: string): boolean {
  return name.toLowerCase() === CHART_RENDER_TOOL;
}

export function chartChipsOf(item: ToolTranscriptItem): readonly ToolRowCell[] {
  const view = chartToolViewOf(item.name, item.args, item.details, item.status);
  return view === null ? [] : view.cells;
}

export const chartToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    chartToolViewOf(item.name, item.args, item.details, item.status),
    CHART_WORDS,
    headOf,
  );

function headOf(_tool: string, view: ChartToolView): string {
  const figure = view.figure;

  if (figure.status === "invalid") {
    return chartFailureLine(figure);
  }
  const axis = axisCell(figure);

  return headerLineOf(
    [
      figure.kind,
      axis,
      figure.series.length === 0 ? "" : `${figure.series.length} series`,

      figure.caption,
    ]
      .filter((part) => part !== "")
      .join(" · "),
    [],
  );
}

function badRows(view: ChartToolView): ToolPaintRow[] {
  return view.figure.bad.slice(0, MAX_READOUT_POINTS).map((bad) => ({
    key: `p-${String(bad.at)}`,

    id: `p-${String(bad.at)}`,
    primary: `point ${String(bad.at + 1)}${bad.label === "" ? "" : ` · ${bad.label}`}`,
    secondary: `${bad.value === "" ? "(empty)" : bad.value} is not a number`,
    badge: "invalid",
    tone: "bad" as ToolRowTone,
  }));
}

export interface ChartToolRowsProps {
  item: ToolTranscriptItem;
}

export function ChartToolRows({ item }: ChartToolRowsProps): JSX.Element {
  const t = useAdwaita();

  if (item.status === "running") {
    return <ToolRunning />;
  }

  const view = chartToolViewOf(item.name, item.args, item.details, item.status);
  if (view === null) return <ToolUnknownResult item={item} tool={item.name} />;

  const { figure } = view;
  const data = plotDataOf(figure);
  const legend = legendOf(figure, t);

  return (
    <div style={toolBodyStack(t)}>
      {figure.status === "ok" ? (
        <AdwaitaChart
          data={data}
          type={figure.kind}
          color={plotColor(t, figure.tone)}
          colors={seriesColors(t)}
          height={figure.height}
          width={figure.width}
          grid={figure.grid}
          markers={figure.kind === "line" ? figure.markers : false}
          fill={figure.kind === "line" ? figure.fill : false}
          labels={figure.labels}
          dash={figure.dash ?? undefined}
          emphasis={figure.emphasis ?? undefined}
          style={{ width: "100%", minWidth: 0 }}
        />
      ) : null}

      {figure.status === "ok" && legend.length > 0 ? (
        <ChartLegend items={legend} style={{ paddingLeft: 0 }} />
      ) : null}

      {figure.status === "invalid" ? (
        <ToolRowList
          rows={badRows(view)}
          variants={CHART_BADGE_VARIANTS}
          pressable={false}
        />
      ) : null}

      <ToolStatusNote
        status={view.status}
        note={
          figure.status === "ok" || figure.status === "invalid"
            ? ""
            : figure.error
        }
        tones={CHART_STATUS_TONES}
        icons={CHART_STATUS_ICONS}
      />
    </div>
  );
}
