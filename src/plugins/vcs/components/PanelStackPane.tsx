import type { JSX } from "react";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { PanelList, type PanelListProps } from "./PanelList";
import { PaneEmpty } from "./PaneEmpty";
import { PANEL_LIST_CAP } from "../constants";

export interface PanelStackPaneProps<T> extends PanelListProps<T> {
  error: string | null;

  emptyText: string;
}

export function PanelStackPane<T>({
  rows,
  sel,
  listRef,
  rowKey,
  rowOf,
  error,
  emptyText,
}: PanelStackPaneProps<T>): JSX.Element {
  const s = usePanelChrome();
  const capped = rows.slice(0, PANEL_LIST_CAP);

  return (
    <div style={s.listPane()}>
      {error !== null ? (
        <PaneEmpty text={error} style={s.emptyPane} />
      ) : capped.length === 0 ? (
        <PaneEmpty text={emptyText} style={s.emptyPane} />
      ) : (
        <PanelList
          rows={capped}
          sel={sel}
          listRef={listRef}
          rowKey={rowKey}
          rowOf={rowOf}
        />
      )}
    </div>
  );
}
