import { T, useAdwaita } from "adwaita-gpuix";
import type { AdwaitaTheme } from "adwaita-gpuix";
import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import { centerRow, ellipsisFill } from "../../lib/ui/layout";
import { mutedText } from "../../lib/ui/theme";
import { figureGap } from "../../lib/ui/tokens";
import { panelGap, usePanelChrome } from "../../lib/composer/chrome";
import {
  revisionPanelRows,
  type RevisionBandRow,
} from "../../lib/composer/revisions";
import { ComposerPanelTable, composerPanelShapeOf } from "./panelTable";

// The shape every record pane stands in: the version list, the rule, the bar
// that says which version the pane reads, and the page under it. What the page
// holds is the plugin's own business.

export interface RevisionPaneProps {
  rows: readonly RevisionBandRow[];

  at: number;

  focused: boolean;

  bar: string;

  barEnd?: JSX.Element;

  lists?: boolean;

  /** Words for a record with no versions; without them the pane draws its page. */
  emptyText?: string;

  onSelect(version: number): void;

  page: JSX.Element;
}

export function RevisionPaneEmpty(props: { text: string }): JSX.Element {
  const s = usePanelChrome();
  const t = useAdwaita();
  return (
    <div style={s.emptyPane}>
      <T size="caption" color={mutedText(t)}>
        {props.text}
      </T>
    </div>
  );
}

const barRow = (t: AdwaitaTheme): StyleDesc =>
  centerRow(figureGap(t), { width: "100%", flexShrink: 0 });

const pageColumn = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  flexGrow: 1,
  flexBasis: 0,
  minHeight: 0,
  width: "100%",
  minWidth: 0,
  gap: panelGap(t),
  overflowY: "scroll",
});

export function RevisionPane(props: RevisionPaneProps): JSX.Element {
  const s = usePanelChrome();
  const t = useAdwaita();

  if (props.rows.length === 0 && props.emptyText !== undefined)
    return <RevisionPaneEmpty text={props.emptyText} />;

  const lists = props.lists ?? true;
  const versions = revisionPanelRows(props.rows);

  return (
    <div style={s.fillColumn}>
      {lists ? (
        <>
          <div style={s.rowList(props.rows.length)}>
            <ComposerPanelTable
              rows={versions}
              shape={composerPanelShapeOf(versions)}
              start={0}
              active={props.at}
              focused={props.focused}
              onPick={(row) => props.onSelect(Number(row.key))}
            />
          </div>

          <div style={s.paneRuleH} />

          <div style={barRow(t)}>
            <T
              size="caption"
              color={mutedText(t)}
              style={ellipsisFill({ textAlign: "left" })}
            >
              {props.bar}
            </T>
            {props.barEnd ?? null}
          </div>
        </>
      ) : null}

      <div style={pageColumn(t)}>{props.page}</div>
    </div>
  );
}
