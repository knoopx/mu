import { type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { HAIRLINE, MARK_HANG, lineBox } from "./tokens";

export const toolGrow: StyleDesc = { flexShrink: 1, minWidth: 0 };

export const toolText = (t: AdwaitaTheme): StyleDesc => ({
  ...toolGrow,
  lineHeight: lineBox(t, "caption"),
});

export const toolMark: StyleDesc = {
  flexShrink: 0,
  marginLeft: -MARK_HANG,
};

export function toolColumn(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 0,
    paddingLeft: 0,
    paddingRight: t.space.sm,
    minWidth: 0,
    flexShrink: 1,
  };
}

export function toolGapColumn(t: AdwaitaTheme): StyleDesc {
  return {
    ...toolColumn(t),
    gap: t.space.xs,
  };
}

export function toolLine(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: lineBox(t, "caption"),
    paddingTop: t.space.xs,
    paddingBottom: t.space.xs,
    minWidth: 0,
    flexShrink: 0,
  };
}

export function toolLineFlush(t: AdwaitaTheme): StyleDesc {
  return {
    ...toolLine(t),
    paddingTop: 0,
    paddingBottom: 0,
  };
}

export function toolCell(t: AdwaitaTheme, first: boolean): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    borderTopWidth: first ? 0 : HAIRLINE,
    borderColor: t.color.divider.default,
    minWidth: 0,
    flexShrink: 0,
  };
}

export const toolEllipsis: StyleDesc = {
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};

export const toolOneLine: StyleDesc = {
  ...toolGrow,
  ...toolEllipsis,
};

export const toolMonoOneLine = (t: AdwaitaTheme): StyleDesc => ({
  ...toolOneLine,
  fontFamily: t.type.fontFamilyMono,
});

export const toolBodyColumn: StyleDesc = {
  display: "flex",
  flexDirection: "column",
  gap: 0,
  flexGrow: 1,
  flexBasis: 0,
  minWidth: 0,
  pointerEvents: "none",
};
