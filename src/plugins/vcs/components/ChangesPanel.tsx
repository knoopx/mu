import type { JSX } from "react";
import { GraphGutter, useAdwaita } from "adwaita-gpuix";
import { ComposerOptionRow } from "../../core/components/composer/rows";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { bookmarkInk } from "../../core/lib/ui/theme";
import { changeRowSpecs } from "../lib/changeRows";
import { FilePreviewPane } from "./FilePreviewPane";
import { PanelStackPane } from "./PanelStackPane";
import type { ChangesPanelState } from "../hooks/useChangesPanel";

export function ChangesPanel({
  panel,
}: {
  panel: ChangesPanelState;
}): JSX.Element {
  const s = usePanelChrome();
  const t = useAdwaita();
  const rows = changeRowSpecs(panel.rows, {
    graph: panel.graph,
    bookmarks: panel.bookmarks,
    currentId: panel.currentId,
    sel: panel.sel,
    accent: t.color.accent.base,
    markInk: bookmarkInk(t),
  });

  return (
    <div style={s.splitRow}>
      <PanelStackPane
        rows={rows}
        sel={panel.sel}
        listRef={panel.stackListRef}
        error={panel.error}
        emptyText="No changes in this revset"
        rowKey={(row) => row.change.change_id}
        rowOf={(row, i) => (
          <ComposerOptionRow
            label={row.label}
            description={row.age}
            gutter={
              row.node === null ? undefined : (
                <GraphGutter
                  node={row.node}
                  prev={row.prev}
                  laneCount={panel.laneCount}
                  selected={i === panel.sel}
                  dotStroke={row.dotStroke}
                  selectedStroke={t.color.text.primary}
                />
              )
            }
            labelScrolls={row.labelScrolls}
            figures={row.figures}
            tabular
            picked={row.picked}
            dimmed={row.dimmed}
            active={i === panel.sel}
            focused={panel.focus === "stack"}
            onClick={() => panel.selectChange(row.index)}
          />
        )}
      />
      <div style={s.paneRule} />
      <FilePreviewPane
        state={panel}
        image={panel.image}
        emptyText="No files in this change"
      />
    </div>
  );
}
