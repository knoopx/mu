import { Icon, T, useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import type { JSX } from "react";

import {
  mutedText,
  rowActiveFill,
  rowHoverFill,
} from "../../core/lib/ui/theme";
import {
  emphasisWeight,
  figureGap,
  INLINE_GLYPH,
  ROW_DETAIL,
} from "../../core/lib/ui/tokens";
import { TIME_ICON } from "../constants";
import {
  digitsOf,
  laneColumn,
  laneRowHeight,
  LANE_GAP,
  LANE_WIDTH,
  pointBox,
  POINT_RING,
} from "../lib/lane";
import type { PlanLaneRow, PlanStatus } from "../types";

function pointPaint(
  t: AdwaitaTheme,
  status: PlanStatus,
): { fill: string; ring: string; digit: string } {
  if (status === "in_progress")
    return {
      fill: t.color.accent.base,
      ring: "transparent",
      digit: t.color.accent.fg,
    };
  if (status === "completed")
    return {
      fill: t.color.divider.strong,
      ring: "transparent",
      digit: mutedText(t),
    };

  return {
    fill: "transparent",
    ring: t.color.divider.strong,
    digit: t.color.text.dim,
  };
}

function wordInk(t: AdwaitaTheme, status: PlanStatus): string {
  if (status === "in_progress") return t.color.accent.base;
  if (status === "completed") return mutedText(t);
  return t.color.text.primary;
}

function StepPoint({
  row,
  digits,
  above,
  below,
}: {
  row: PlanLaneRow;
  digits: number;
  above: boolean;
  below: boolean;
}): JSX.Element {
  const t = useAdwaita();
  const box = pointBox(t, digits);
  const paint = pointPaint(t, row.status);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: laneColumn(t, digits),
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: LANE_WIDTH,
          height: above ? LANE_GAP : 0,
          flexShrink: 0,
          backgroundColor: t.color.divider.strong,
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          height: box,
          width: box,
          minWidth: box,
          flexShrink: 0,
          borderRadius: t.radius.full,
          borderWidth: POINT_RING,
          borderColor: paint.ring,
          backgroundColor: paint.fill,
        }}
      >
        <T
          size={ROW_DETAIL}
          weight={emphasisWeight(t)}
          align="center"
          color={paint.digit}
          style={{ fontFamily: t.type.fontFamilyMono, lineHeight: box }}
        >
          {String(row.at)}
        </T>
      </div>

      <div
        style={{
          width: LANE_WIDTH,
          height: below ? LANE_GAP : 0,
          flexShrink: 0,
          backgroundColor: t.color.divider.strong,
        }}
      />
    </div>
  );
}

function StepTime({
  row,
  live,
}: {
  row: PlanLaneRow;
  live: boolean;
}): JSX.Element | null {
  const t = useAdwaita();
  if (row.duration === "") return null;

  const running = row.status === "in_progress";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        flexShrink: 0,
        gap: figureGap(t),
      }}
    >
      <Icon
        name={TIME_ICON}
        size={INLINE_GLYPH}
        color={running ? t.color.accent.base : mutedText(t)}
      />
      <T
        size="caption"
        align="right"
        color={running && live ? t.color.accent.base : t.color.text.primary}
        style={{ fontFamily: t.type.fontFamilyMono }}
      >
        {row.duration}
      </T>
    </div>
  );
}

function rowShell(
  t: AdwaitaTheme,
  gap: number,
  height: number,
  pickable: boolean,
): StyleDesc {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap,
    height,
    ...(pickable
      ? {
          cursor: "pointer",
          borderRadius: t.radius.sm,
          hover: { backgroundColor: rowHoverFill(t) },
          active: { backgroundColor: rowActiveFill(t) },
        }
      : {}),
  };
}

export interface PlanLaneProps {
  rows: readonly PlanLaneRow[];

  live: boolean;

  onPick?: (row: PlanLaneRow) => void;
}

export function PlanLane({ rows, live, onPick }: PlanLaneProps): JSX.Element {
  const t = useAdwaita();
  const gap = figureGap(t);
  const digits = digitsOf(rows.length);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        minWidth: 0,
      }}
    >
      {rows.map((row, at) => {
        const pickable = onPick !== undefined && row.startedAt !== null;

        return (
          <div
            key={row.key}
            onClick={pickable ? () => onPick?.(row) : undefined}
            style={rowShell(
              t,
              gap,
              laneRowHeight(t, digits, at > 0, at < rows.length - 1),
              pickable,
            )}
          >
            <StepPoint
              row={row}
              digits={digits}
              above={at > 0}
              below={at < rows.length - 1}
            />

            <T
              size="caption"
              color={wordInk(t, row.status)}
              clamp={1}
              style={{ flexGrow: 1, flexBasis: 0, minWidth: 0 }}
            >
              {row.content}
            </T>

            <StepTime row={row} live={live} />
          </div>
        );
      })}
    </div>
  );
}
