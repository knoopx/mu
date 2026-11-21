import type { JSX } from "react";

import { ToolStateNote, ToolRowList } from "../../core/components/ToolDataRows";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import { firstLine } from "../../../utils/truncate";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { ToolPaintRow } from "../../core/lib/ui/toolRowPaint";
import { toolBodyStack } from "../../core/lib/ui/toolRowPaint";
import { sizeFigureOf } from "../lib/size";
import { MAX_TOOLSET_TOOLS, TOOLSET_LIST_TOOL } from "../constants";
import type { ToolsetRow, ToolsetsFigure } from "../types";
import { useAdwaita } from "adwaita-gpuix";

export function isToolsetTool(name: string): boolean {
  return name.toLowerCase() === TOOLSET_LIST_TOOL;
}

function figureOf(details: unknown): ToolsetsFigure | null {
  const figure = details as ToolsetsFigure | null;
  if (figure === null || typeof figure !== "object") return null;
  if (typeof figure.status !== "string" || !Array.isArray(figure.rows))
    return null;
  return figure;
}

const rowPaintOf = (row: ToolsetRow): ToolPaintRow => ({
  key: row.name,
  primary: row.name,
  secondary: row.summary,
  badge: "",

  trailing: sizeFigureOf(row.size),

  tone: row.state === "loaded" ? "ok" : undefined,
});

export const toolsetsPreviewOf = (item: ToolTranscriptItem): string | null => {
  const figure = figureOf(item.details);
  if (figure === null) return firstLine(item.output);

  if (figure.status === "none") return "no toolset declared";

  return partsLine(
    counted(figure.total, "toolset"),
    `${String(figure.loaded)} loaded`,
  );
};

export interface ToolsetRowsProps {
  item: ToolTranscriptItem;
}

export function ToolsetRows({ item }: ToolsetRowsProps): JSX.Element {
  const t = useAdwaita();
  const figure = figureOf(item.details);

  if (figure === null)
    return (
      <div style={toolBodyStack(t)}>
        <ToolStateNote icon="info" text={firstLine(item.output)} />
      </div>
    );

  if (figure.status === "none")
    return (
      <div style={toolBodyStack(t)}>
        <ToolStateNote
          icon="info"
          text="every tool this build registers is core and declared by default"
        />
      </div>
    );

  if (figure.rows.length === 1) {
    const [row] = figure.rows;
    return (
      <div style={toolBodyStack(t)}>
        <ToolStateNote
          icon="list"
          text={row.tools
            .slice(0, MAX_TOOLSET_TOOLS)
            .map((one) => one.name)
            .join(", ")}
        />
      </div>
    );
  }

  return (
    <div style={toolBodyStack(t)}>
      <ToolRowList
        rows={figure.rows.map(rowPaintOf)}
        pressable={false}
        links={false}
        emphasise={false}
      />
    </div>
  );
}
