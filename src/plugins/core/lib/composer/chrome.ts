import { useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import {
  bandRuleInk,
  composerFill,
  panelCursorFill,
  type ComposerTone,
} from "../ui/theme";
import { codeLineBox, HAIRLINE, ROW_HEIGHT } from "../ui/tokens";

const panelPad = (t: AdwaitaTheme): number => t.space.sm;

export const panelPageInset = (t: AdwaitaTheme): number => panelPad(t);

export const panelPadY = (t: AdwaitaTheme): number => panelPad(t);

export const panelInset = (t: AdwaitaTheme): number => panelPad(t);

export const panelRowRadius = (t: AdwaitaTheme): number => t.radius.sm;

export const panelRowFrame = (t: AdwaitaTheme): StyleDesc => ({
  borderRadius: panelRowRadius(t),
  borderBottomWidth: 0,
});

// A panel row answers the pointer only when it is clicked. The cursor's plate is
// the row's one state, so the plate a mouse passes over never changes: a row
// that lights up under the pointer reads as picked when nothing was picked.
export const panelRowPlate = (
  t: AdwaitaTheme,
  active: boolean,
  focused = true,
): StyleDesc => ({
  paddingLeft: panelInset(t),
  paddingRight: panelInset(t),
  borderRadius: panelRowRadius(t),
  cursor: "pointer",
  userSelect: "none",
  backgroundColor: active ? panelCursorFill(t, focused) : "transparent",
});

export const panelGap = (t: AdwaitaTheme): number => t.space.xs;

export const paneGap = (t: AdwaitaTheme): number => 2 * panelGap(t);

const ruleGap = (t: AdwaitaTheme): number => paneGap(t);

export function panelBox(t: AdwaitaTheme, tone: ComposerTone): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    minWidth: 0,
    paddingLeft: panelPageInset(t),
    paddingRight: panelPageInset(t),
    paddingTop: panelPadY(t),
    paddingBottom: panelPadY(t),
    gap: panelGap(t),
    position: "relative",
    borderRadius: t.radius.md,
    borderWidth: 0,
    overflow: "hidden",
    backgroundColor: composerFill(t, tone),
  };
}

export const paneInk = (t: AdwaitaTheme): StyleDesc => ({
  paddingLeft: panelInset(t),
  paddingRight: panelInset(t),
});

export const ruleH = (t: AdwaitaTheme, color: string): StyleDesc => ({
  height: HAIRLINE,
  alignSelf: "stretch",
  flexShrink: 0,
  backgroundColor: color,
  pointerEvents: "none",
});

export const ruleV = (t: AdwaitaTheme, color: string): StyleDesc => ({
  width: HAIRLINE,
  alignSelf: "stretch",
  flexShrink: 0,
  backgroundColor: color,
  pointerEvents: "none",
});

export interface PanelChrome {
  column: StyleDesc;
  fillColumn: StyleDesc;
  splitRow: StyleDesc;
  listPane: (width?: number) => StyleDesc;

  flexPane: (grow: number) => StyleDesc;
  widePane: StyleDesc;
  previewPane: StyleDesc;
  previewCode: StyleDesc;
  paneRule: StyleDesc;
  paneRuleH: StyleDesc;
  rowList: (rows: number) => StyleDesc;

  rowSlot: StyleDesc;

  statusBar: StyleDesc;

  statusMarquee: StyleDesc;

  statusContent: StyleDesc;
  emptyPane: StyleDesc;
}

export function panelChrome(t: AdwaitaTheme): PanelChrome {
  const column: StyleDesc = { display: "flex", flexDirection: "column" };
  return {
    column,
    fillColumn: { ...column, flexGrow: 1, minHeight: 0 },
    splitRow: {
      display: "flex",
      flexDirection: "row",
      gap: paneGap(t),
      flexGrow: 1,
      minHeight: 0,
      minWidth: 0,
    },
    listPane(width = t.control.sidebarWidth): StyleDesc {
      return { ...column, width, flexShrink: 0 };
    },
    flexPane(grow: number): StyleDesc {
      return {
        ...column,
        flexGrow: grow,
        flexBasis: 0,
        minWidth: t.control.sidebarMinWidth,
        minHeight: 0,
      };
    },
    widePane: {
      ...column,
      flexGrow: 1,
      flexBasis: 0,
      minHeight: 0,
      minWidth: 0,
    },
    previewPane: {
      ...column,
      ...paneInk(t),
      flexGrow: 1,
      flexBasis: 0,
      minWidth: 0,
      minHeight: 0,
    },
    previewCode: {
      flexGrow: 1,
      minHeight: 0,
      overflow: "hidden",
      fontSize: t.type.caption,
      lineHeight: codeLineBox(t),
      fontFamily: t.type.fontFamilyMono,
      color: t.color.text.primary,
    },
    paneRule: ruleV(t, bandRuleInk(t)),
    paneRuleH: {
      ...ruleH(t, bandRuleInk(t)),
      marginTop: ruleGap(t),
      marginBottom: ruleGap(t),
    },
    rowList(rows: number): StyleDesc {
      return {
        ...column,
        flexShrink: 0,
        height: rows * ROW_HEIGHT,
        minHeight: 0,
        overflow: "hidden",
      };
    },
    rowSlot: {
      ...column,
      width: "100%",
      flexShrink: 0,
    },
    statusBar: {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      minWidth: 0,
      flexShrink: 0,
      height: t.control.statusBarHeight,
      paddingLeft: panelInset(t),
      paddingRight: panelInset(t),
      backgroundColor: "transparent",
    },
    statusMarquee: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: 0,
    },
    statusContent: {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      gap: t.space.sm,
      flexShrink: 0,
    },
    emptyPane: {
      display: "flex",
      flexGrow: 1,
      minHeight: 0,
      alignItems: "center",
      justifyContent: "center",
    },
  };
}

export function usePanelChrome(): PanelChrome {
  return panelChrome(useAdwaita());
}
