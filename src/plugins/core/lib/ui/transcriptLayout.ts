import { type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import {
  accentBandFill,
  bandFill,
  failureBandFill,
  okBandFill,
  warnBandFill,
} from "./theme";
import { lineBox, ROW_HEIGHT } from "./tokens";

export const PAGE_INSET = 56;

export const pagePad = (t: AdwaitaTheme): number => t.space.sm;

export const pageTopInset = (t: AdwaitaTheme): number =>
  pagePad(t) + ROW_HEIGHT + pagePad(t);

function conversationGap(t: AdwaitaTheme): number {
  return t.space.xl;
}

export function composerGap(t: AdwaitaTheme): number {
  return conversationGap(t);
}

export const previewLineHeight = (t: AdwaitaTheme): number =>
  lineBox(t, "caption");

export const userMessageLineHeight = (t: AdwaitaTheme): number =>
  lineBox(t, "body");

export type ToolBandTone = "answer" | "failure" | "warn" | "ok" | "accent";

function bandFillOf(t: AdwaitaTheme, tone: ToolBandTone): string {
  if (tone === "failure") return failureBandFill(t);
  if (tone === "warn") return warnBandFill(t);
  if (tone === "ok") return okBandFill(t);
  if (tone === "accent") return accentBandFill(t);
  return bandFill(t);
}

export function toolBand(
  t: AdwaitaTheme,
  tone: ToolBandTone = "answer",
): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    gap: t.space.xs,
    minWidth: 0,
    flexShrink: 1,
    padding: t.space.sm,
    borderRadius: t.radius.sm,
    borderWidth: 0,
    backgroundColor: bandFillOf(t, tone),
  };
}
