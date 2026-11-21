import { type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { composerFieldSize, fieldLineBox, fieldPadY } from "./fieldRows";
import { panelInset } from "./chrome";
import { ROW_HEIGHT } from "../ui/tokens";

export function composerFieldRow(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    alignContent: "center",
    alignSelf: "stretch",
    gap: t.space.md,
    minHeight: ROW_HEIGHT,
    flexShrink: 0,
    minWidth: 0,
  };
}

function composerFieldStyle(t: AdwaitaTheme): StyleDesc {
  return {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    lineHeight: fieldLineBox(t),
    paddingLeft: panelInset(t),
    paddingTop: fieldPadY(t),
    paddingBottom: fieldPadY(t),
    fontSize: composerFieldSize(t),
    fontFamily: t.type.fontFamily,
    color: t.color.text.primary,
    backgroundColor: "transparent",
    borderWidth: 0,
  };
}

export function composerFieldLineStyle(t: AdwaitaTheme): StyleDesc {
  return {
    ...composerFieldStyle(t),
    height: ROW_HEIGHT,
    minHeight: ROW_HEIGHT,
  };
}

export function composerFieldBox(t: AdwaitaTheme): StyleDesc {
  return composerFieldStyle(t);
}
