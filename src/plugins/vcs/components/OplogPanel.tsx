import type { JSX } from "react";
import { ComposerOptionRow } from "../../core/components/composer/rows";
import { operationAge, rowLabel } from "../lib/rowText";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { FilePreviewPane } from "./FilePreviewPane";
import { PanelStackPane } from "./PanelStackPane";
import type { OplogPanelState } from "../hooks/useOplogPanel";

export function OplogPanel({ panel }: { panel: OplogPanelState }): JSX.Element {
  const s = usePanelChrome();

  return (
    <div style={s.splitRow}>
      <PanelStackPane
        rows={panel.rows}
        sel={panel.sel}
        listRef={panel.stackListRef}
        error={panel.error}
        emptyText="No operations"
        rowKey={(entry) => entry.op}
        rowOf={(entry, i) => (
          <ComposerOptionRow
            label={rowLabel(entry.description)}
            description={operationAge(entry.time)}
            tabular
            picked={i === 0}
            active={i === panel.sel}
            focused={panel.focus === "stack"}
            onClick={() => panel.selectOp(i)}
          />
        )}
      />
      <div style={s.paneRule} />
      <FilePreviewPane
        state={panel}
        image={null}
        emptyText="No files in this operation"
      />
    </div>
  );
}
