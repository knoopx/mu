import { useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import { type JSX } from "react";
import {
  type LinearGradientBackground,
  type LinearGradientStop,
  type StyleDesc,
} from "@gpuix/react";
import { clamp } from "../../../../utils/clamp";
import {
  composerFill,
  mixHex,
  mutedText,
  plateOver,
  withAlpha,
} from "../../lib/ui/theme";
import { PILL_HEIGHT } from "../../lib/ui/tokens";

const PILL_LABEL_MAX_WIDTH = 240;

export const CONTEXT_RING_WIDTH = 1;

const CONTEXT_RING_ANGLE = 90;

export const CONTEXT_RING_LEAD = 16;

const CONTEXT_RING_FADE = 0.1;

const CONTEXT_WARN_FROM = 0.35;
const CONTEXT_WARN_TO = 0.55;

const CONTEXT_DANGER_FROM = 0.6;
const CONTEXT_DANGER_TO = 0.8;

function pillBox(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    height: PILL_HEIGHT,
    paddingLeft: t.space.sm,
    paddingRight: t.space.sm,
    borderRadius: t.radius.full,
    borderWidth: 0,
    backgroundColor: pillFill(t),
    flexShrink: 1,
    minWidth: 0,
    alignSelf: "center",
    userSelect: "none",
    pointerEvents: "none",
  };
}

function pillFill(t: AdwaitaTheme): string {
  return plateOver(t, composerFill(t));
}

function pillText(t: AdwaitaTheme): StyleDesc {
  return {
    fontSize: t.type.caption,
    lineHeight: PILL_HEIGHT,
    fontFamily: t.type.fontFamily,
    color: mutedText(t),
    whiteSpace: "nowrap",
    flexShrink: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    maxWidth: PILL_LABEL_MAX_WIDTH,
    userSelect: "none",
  };
}

export interface ComposerPillProps {
  label: string;
}

export function ComposerPill(props: ComposerPillProps): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={pillBox(t)}>
      <text style={pillText(t)}>{props.label}</text>
    </div>
  );
}

export interface MeterInks {
  success: string;
  warning: string;
  destructive: string;
}

export const usableContext = (total: number, reserve: number = 0): number =>
  Math.max(0, total - Math.max(0, reserve));

export const contextFraction = (
  used: number,
  total: number,
  reserve: number = 0,
): number => {
  const room = usableContext(total, reserve);
  if (room > 0) return clamp(used / room, 1);
  return used > 0 ? 1 : 0;
};

const meterEdge = (fraction: number): number => clamp(fraction, 1);

const meterRamp = (fraction: number, from: number, to: number): number =>
  clamp((fraction - from) / (to - from), 1);

export const meterInk = (fraction: number, inks: MeterInks): string => {
  const spent = meterEdge(fraction);
  const warm = mixHex(
    inks.success,
    inks.warning,
    meterRamp(spent, CONTEXT_WARN_FROM, CONTEXT_WARN_TO),
  );
  return mixHex(
    warm,
    inks.destructive,
    meterRamp(spent, CONTEXT_DANGER_FROM, CONTEXT_DANGER_TO),
  );
};

const meterTail = (fraction: number): number =>
  Math.max(0, meterEdge(fraction) - CONTEXT_RING_FADE);

export const meterStops = (
  inks: MeterInks,
  fraction: number,
): [LinearGradientStop, LinearGradientStop] => {
  const color = meterInk(fraction, inks);
  const clear = withAlpha(color, 0);
  const edge = meterEdge(fraction);

  if (edge <= 0)
    return [
      { color: clear, position: 0 },
      { color: clear, position: 1 },
    ];
  if (edge >= 1)
    return [
      { color, position: 0 },
      { color, position: 1 },
    ];
  return [
    { color, position: meterTail(fraction) },
    { color: clear, position: edge },
  ];
};

export interface ContextRingBands {
  lead: LinearGradientBackground;

  body: LinearGradientBackground;
}

export const contextRing = (
  inks: MeterInks,
  fraction: number,
): ContextRingBands | null => {
  if (meterEdge(fraction) <= 0) return null;
  const color = meterInk(fraction, inks);
  return {
    lead: {
      type: "linear-gradient",
      angle: CONTEXT_RING_ANGLE,
      colorSpace: "srgb",
      stops: [
        { color: withAlpha(color, 0), position: 0 },
        { color, position: 1 },
      ],
    },
    body: {
      type: "linear-gradient",
      angle: CONTEXT_RING_ANGLE,
      colorSpace: "srgb",
      stops: meterStops(inks, fraction),
    },
  };
};
