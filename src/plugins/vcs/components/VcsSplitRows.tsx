import type { JSX } from "react";
import { useAdwaita, type IconName } from "adwaita-gpuix";

import {
  ToolRowList,
  ToolStateNote,
  ToolStatusNote,
} from "../../core/components/ToolDataRows";
import { toolCellOf, type ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import { toolGapColumn } from "../../core/lib/ui/toolRows";
import { VCS_BADGE_VARIANTS } from "../constants";
import type { VcsToolView } from "../types";

const SPLIT_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  "empty-selected": "warn",
};

const SPLIT_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  "empty-selected": "warning",
};

export interface VcsSplitRowsProps {
  view: VcsToolView;
}

export function VcsSplitRows({ view }: VcsSplitRowsProps): JSX.Element {
  const t = useAdwaita();
  const placement = toolCellOf(view.cells, "insert_after");

  return (
    <div style={toolGapColumn(t)}>
      <ToolRowList rows={view.rows} variants={VCS_BADGE_VARIANTS} />
      {placement === "" ? null : (
        <ToolStateNote
          icon="subdirectoryArrowRight"
          tone="accent"
          text={`remaining placed after ${placement}`}
        />
      )}
      <ToolStatusNote
        status={view.status}
        note={view.note}
        tones={SPLIT_STATUS_TONES}
        icons={SPLIT_STATUS_ICONS}
      />
    </div>
  );
}
