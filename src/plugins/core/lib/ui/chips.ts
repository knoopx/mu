import type { AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { figureChipFill } from "./theme";
import { PILL_HEIGHT, ROW_CHIP_HEIGHT } from "./tokens";

export const rowChip = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.xs,
  height: ROW_CHIP_HEIGHT,
  paddingLeft: t.space.sm,
  paddingRight: t.space.sm,
  borderRadius: t.radius.full,
  backgroundColor: figureChipFill(t),
  flexShrink: 0,
  userSelect: "none",
});

export const pillChip = (t: AdwaitaTheme): StyleDesc => ({
  ...rowChip(t),
  height: PILL_HEIGHT,
  paddingLeft: t.space.md,
  paddingRight: t.space.md,
});

export const chipGap = (t: AdwaitaTheme): number => t.space.xs;

export const chipGroup = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: chipGap(t),

  flexShrink: 1,
  minWidth: 0,
  overflow: "hidden",
});

export const chipWrap = (t: AdwaitaTheme): StyleDesc => ({
  ...chipGroup(t),
  flexWrap: "wrap",
  flexShrink: 0,
  overflow: "visible",
});
