import {
  CHART_SERIES,
  isDarkScheme,
  type AdwaitaTheme,
  type KbdColors,
} from "adwaita-gpuix";
import type { GpuixTheme, StyleDesc } from "@gpuix/react";

import {
  ELEVATION,
  codeLineBox,
  headingLineBox,
  lineBox,
  lineBoxAt,
} from "./tokens";

function rgbTriplet(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = rgbTriplet(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

export function mixHex(a: string, b: string, weight: number): string {
  const w = Math.max(0, Math.min(1, weight));
  const [ar, ag, ab] = rgbTriplet(a);
  const [br, bg, bb] = rgbTriplet(b);
  const chan = (av: number, bv: number) =>
    Math.round(av + (bv - av) * w)
      .toString(16)
      .padStart(2, "0");
  return `#${chan(ar, br)}${chan(ag, bg)}${chan(ab, bb)}`;
}

const MUTED_RAISE = 0.45;

const MUTED_CHIP_RAISE = 0.75;

const TINT_WEIGHT = 0.22;

export function mutedText(t: AdwaitaTheme): string {
  return mixHex(t.color.text.dim, t.color.text.primary, MUTED_RAISE);
}

export type FigureInk = "meta" | "row";

export function figureInk(
  t: AdwaitaTheme,
  ink: FigureInk = "meta",
  dimmed = false,
): string {
  return ink === "row" && !dimmed ? t.color.text.primary : mutedText(t);
}

export function bookmarkInk(t: AdwaitaTheme): string {
  return t.color.functional.warning;
}

const PLATE_RAISE = 0.12;

const BAND_SINK = 0.05;

const WELL_LIGHTNESS_FLOOR = 0.03;

const PLATE_PRESS_RAISE = 0.2;

const USER_PLATE_RAISE = 0.13;

export function plateOver(t: AdwaitaTheme, page: string): string {
  return mixHex(page, t.color.text.primary, PLATE_RAISE);
}

export function plateOverPress(t: AdwaitaTheme, page: string): string {
  return mixHex(page, t.color.text.primary, PLATE_PRESS_RAISE);
}

function bandWell(page: string): string {
  const [hue, saturation, lightness] = hslTriplet(page);
  return hexFromHsl(
    hue,
    saturation,
    Math.max(WELL_LIGHTNESS_FLOOR, lightness - BAND_SINK),
  );
}

export function figureChipFill(t: AdwaitaTheme): string {
  return plateOver(t, paneFill(t));
}

export function figureChipHoverFill(t: AdwaitaTheme): string {
  return plateOverPress(t, paneFill(t));
}

function toneHue(t: AdwaitaTheme, tone: ComposerTone): string | null {
  if (tone === "confirm") return t.color.functional.destructive;
  if (tone === "awaiting") return t.color.accent.base;
  return null;
}

function tinted(t: AdwaitaTheme, base: string, tone: ComposerTone): string {
  const hue = toneHue(t, tone);
  return hue === null ? base : mixHex(base, hue, TINT_WEIGHT);
}

export function tintedMuted(
  t: AdwaitaTheme,
  tone: ComposerTone = "idle",
): string {
  return tinted(t, mutedText(t), tone);
}

export function tintedChipText(t: AdwaitaTheme, tone: ComposerTone): string {
  return tinted(
    t,
    mixHex(t.color.text.dim, t.color.text.primary, MUTED_CHIP_RAISE),
    tone,
  );
}

export function tintedFill(t: AdwaitaTheme, tone: ComposerTone): string {
  return tinted(t, t.color.surface.button, tone);
}

export function tintedBorder(t: AdwaitaTheme, tone: ComposerTone): string {
  return tinted(t, t.color.border.default, tone);
}

function panelFill(t: AdwaitaTheme): string {
  return bandWell(paneFill(t));
}

export function paneFill(t: AdwaitaTheme): string {
  return t.color.surface.headerbar;
}

export function paneRuleInk(t: AdwaitaTheme, edge = false): string {
  return edge ? t.color.divider.strong : t.color.divider.default;
}

const RULE_RAISE = 0.12;

export function ruleOver(t: AdwaitaTheme, surface: string): string {
  return mixHex(surface, t.color.text.primary, RULE_RAISE);
}

export function bandRuleInk(
  t: AdwaitaTheme,
  tone: ComposerTone = "idle",
): string {
  return tinted(t, ruleOver(t, composerFill(t)), tone);
}

export function bandFill(t: AdwaitaTheme): string {
  return bandWell(paneFill(t));
}

export function patchHeaderFill(t: AdwaitaTheme): string {
  return bandWell(bandFill(t));
}

export function failureBandFill(t: AdwaitaTheme): string {
  return t.color.functional.destructiveTint;
}

export function warnBandFill(t: AdwaitaTheme): string {
  return t.color.functional.warningTint;
}

export function okBandFill(t: AdwaitaTheme): string {
  return t.color.functional.successTint;
}

export function accentBandFill(t: AdwaitaTheme): string {
  return t.color.accent.tint;
}

export function userBandFill(t: AdwaitaTheme): string {
  return mixHex(paneFill(t), t.color.accent.base, USER_PLATE_RAISE);
}

const SERIES_STEP = 0.13;

const SERIES_HUE_RUN = 3;

const SERIES_MIN_HUE_GAP = 30;

const SERIES_MIN_LEAD = 2.8;

const SERIES_QUIET_STANDS = [6.0, 4.7, 3.7, 2.9, 2.3] as const;

const SERIES_L_FLOOR = 0.16;
const SERIES_L_CEILING = 0.88;

function hslTriplet(hex: string): [number, number, number] {
  const [r, g, b] = rgbTriplet(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const span = max - min;
  const saturation = span === 0 ? 0 : span / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (span > 0) {
    if (max === r) hue = ((g - b) / span) % 6;
    else if (max === g) hue = (b - r) / span + 2;
    else hue = (r - g) / span + 4;
  }
  return [((hue + 6) % 6) * 60, saturation, lightness];
}

const HUE_SLOTS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 2],
  [2, 1],
  [2, 0],
  [0, 2],
];

function hexFromHsl(
  hue: number,
  saturation: number,
  lightness: number,
): string {
  const l = Math.max(0, Math.min(1, lightness));
  const s = Math.max(0, Math.min(1, saturation));
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const position = (((hue % 360) + 360) % 360) / 60;
  const sector = Math.floor(position);

  const leg = chroma * (1 - Math.abs((position % 2) - 1));
  const channels = [0, 0, 0];
  const [chromaChannel, legChannel] = HUE_SLOTS[sector];
  channels[chromaChannel] = chroma;
  channels[legChannel] = leg;
  const match = l - chroma / 2;
  const hex = channels
    .map((v) =>
      Math.round((v + match) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
  return `#${hex}`;
}

function shiftLightness(hex: string, delta: number): string {
  const [hue, saturation, lightness] = hslTriplet(hex);
  const away = Math.max(
    SERIES_L_FLOOR,
    Math.min(SERIES_L_CEILING, lightness + delta),
  );
  return hexFromHsl(hue, saturation, away);
}

function luminance(hex: string): number {
  const [r, g, b] = rgbTriplet(hex)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (high + 0.05) / (low + 0.05);
}

function liftFrom(
  hex: string,
  page: string,
  wanted: number,
  step: number,
): string {
  let ink = hex;
  for (let at = 0; at < 8 && contrastRatio(ink, page) < wanted; at += 1) {
    const next = shiftLightness(ink, step);
    if (next === ink) break;
    ink = next;
  }
  return ink;
}

function mixToContrast(ink: string, page: string, wanted: number): string {
  if (contrastRatio(ink, page) <= wanted) return ink;
  let low = 0;
  let high = 0.98;
  for (let at = 0; at < 24; at += 1) {
    const middle = (low + high) / 2;
    if (contrastRatio(mixHex(ink, page, middle), page) > wanted) low = middle;
    else high = middle;
  }
  return mixHex(ink, page, (low + high) / 2);
}

function hueGap(a: string, b: string): number {
  const apart = Math.abs(hslTriplet(a)[0] - hslTriplet(b)[0]);
  return Math.min(apart, 360 - apart);
}

export function seriesRamp(t: AdwaitaTheme, count: number): string[] {
  const page = paneFill(t);

  const away = isDarkScheme(t.scheme) ? SERIES_STEP : -SERIES_STEP;
  const loud: string[] = [
    liftFrom(t.color.accent.base, page, SERIES_MIN_LEAD, away),
  ];
  for (const stand of CHART_SERIES[t.scheme]) {
    if (loud.length >= SERIES_HUE_RUN) break;
    const ink = liftFrom(stand, page, SERIES_MIN_LEAD, away);
    if (loud.some((held) => hueGap(held, ink) < SERIES_MIN_HUE_GAP)) continue;
    loud.push(ink);
  }

  const quiet = SERIES_QUIET_STANDS.map((stand) =>
    mixToContrast(t.color.text.secondary, page, stand),
  );
  return Array.from(
    { length: Math.max(0, count) },
    (_unused, at) => loud[at] ?? quiet[(at - loud.length) % quiet.length],
  );
}

const CATEGORY_HUE_STRIDE = 137.508;

const CATEGORY_MIN_SATURATION = 0.42;

const CATEGORY_STAND = 3.2;

const CATEGORY_LIGHTNESS: Record<"dark" | "light", number> = {
  dark: 0.66,
  light: 0.4,
};

export function categoryRamp(t: AdwaitaTheme, count: number): string[] {
  const page = paneFill(t);
  const dark = isDarkScheme(t.scheme);
  const [accentHue, accentSaturation] = hslTriplet(t.color.accent.base);
  const saturation = Math.max(accentSaturation, CATEGORY_MIN_SATURATION);
  const lightness = CATEGORY_LIGHTNESS[dark ? "dark" : "light"];
  const away = dark ? SERIES_STEP : -SERIES_STEP;
  return Array.from({ length: Math.max(0, count) }, (_unused, at) =>
    liftFrom(
      hexFromHsl(accentHue + at * CATEGORY_HUE_STRIDE, saturation, lightness),
      page,
      CATEGORY_STAND,
      away,
    ),
  );
}

export type ComposerTone = "idle" | "awaiting" | "confirm";

export function composerFill(
  t: AdwaitaTheme,
  tone: ComposerTone = "idle",
): string {
  if (tone === "confirm") return t.color.functional.destructiveTint;
  if (tone === "awaiting") return t.color.accent.tint;
  return bandWell(paneFill(t));
}

export function rowHoverFill(t: AdwaitaTheme): string {
  return plateOver(t, bandFill(t));
}

export function rowActiveFill(t: AdwaitaTheme): string {
  return plateOverPress(t, bandFill(t));
}

const CURSOR_RAISE = 0.07;

export function rowQuietFill(t: AdwaitaTheme): string {
  return mixHex(bandFill(t), t.color.text.primary, CURSOR_RAISE);
}

export function panelCursorFill(t: AdwaitaTheme, focused: boolean): string {
  return focused ? t.color.accent.tint : rowQuietFill(t);
}

export type ProseScale = "page" | "band";

const headingSizesOf = (
  type: AdwaitaTheme["type"],
  scale: ProseScale,
): number[] =>
  scale === "page"
    ? [type.title1, type.title2, type.title3, type.title4]
    : [type.title4, type.title4, type.caption, type.caption];

function composeNativeTheme(
  t: AdwaitaTheme,
  tone: ComposerTone,
  scale: ProseScale = "page",
): GpuixTheme {
  const c = t.color;
  const chart = c.chart.series;
  const type = t.type;
  const text = {
    micro: type.micro,
    small: type.caption,
    body: type.body,
    title: type.title4,
    title1: type.title1,
    title2: type.title2,
    title3: type.title3,
    title4: type.title4,
  };
  const space = {
    xs: t.space.xs,
    sm: t.space.sm,
    md: t.space.md,
    lg: t.space.lg,
    xl: t.space.xl,
  };
  const radius = {
    xs: t.radius.xs,
    sm: t.radius.sm,
    md: t.radius.md,
  };

  const proseSize = scale === "page" ? text.body : text.small;
  const proseLineHeight =
    scale === "page" ? lineBox(t, "body") : lineBox(t, "caption");
  const mdHeadingSizes = headingSizesOf(type, scale);
  const mdHeadingLineHeights = mdHeadingSizes.map((size) =>
    scale === "page" ? headingLineBox(t, size) : lineBoxAt(t, "caption", size),
  );

  return {
    appearance: isDarkScheme(t.scheme) ? "dark" : "light",
    bg: c.surface.window,
    border: tintedBorder(t, tone),
    text: c.text.primary,
    textMuted: tintedMuted(t, tone),
    textFaint: tintedMuted(t, tone),
    textDim: tintedMuted(t, tone),
    accent: c.accent.base,
    caret: c.accent.base,
    codeText: tone === "idle" ? c.text.secondary : tintedChipText(t, tone),
    codeWash: tone === "idle" ? panelFill(t) : tintedFill(t, tone),
    diffAdd: c.functional.successTint,
    diffDel: c.functional.destructiveTint,

    diffHunkBg: patchHeaderFill(t),
    fontSans: type.fontFamily,
    fontMono: type.fontFamilyMono,
    syntax: {
      comment: tintedMuted(t, tone),
      keyword: c.accent.base,
      string: c.functional.success,
      stringSpecial: c.functional.success,
      escape: c.functional.warning,
      number: c.functional.warning,
      boolean: c.functional.warning,
      typeName: chart[4],
      typeBuiltin: chart[4],
      constructor: chart[4],
      function: chart[0],
      functionBuiltin: chart[0],
      macroName: chart[1],
      property: c.text.primary,
      constant: c.functional.warning,
      variable: c.text.primary,
      variableSpecial: tintedMuted(t, tone),
      parameter: c.text.primary,
      operator: c.text.primary,
      punctuation: c.text.primary,
      tag: chart[1],
      attribute: chart[0],
      label: tintedMuted(t, tone),
      invalid: c.functional.destructive,
    },
    metrics: {
      codeTextSize: text.small,
      codeLineHeight: codeLineBox(t, text.small),
      diffTextSize: text.small,
      diffLineHeight: codeLineBox(t, text.small),
      mdTextSize: proseSize,
      mdLineHeight: proseLineHeight,

      mdBlockGap: scale === "page" ? space.md : space.sm,
      mdHeadingSizes,
      mdHeadingLineHeights,
      mdCodePaddingX: space.md,
      mdCodePaddingY: space.sm,
      mdCodeHeaderPaddingY: space.xs,
      mdCodeHeaderTextSize: text.micro,
      mdTableCellPadding: space.sm,
      mdTableMinColumnWidth: space.xl * 4,
      mdTableMinColumnContent: space.md * 4,
      mdInlineCodeRadius: radius.xs,
      mdCodeRadius: radius.md,
    },
  };
}

const nativeThemes = new WeakMap<AdwaitaTheme, Map<string, GpuixTheme>>();

export function buildNativeTheme(
  t: AdwaitaTheme,
  tone: ComposerTone = "idle",
  scale: ProseScale = "page",
): GpuixTheme {
  let byTone = nativeThemes.get(t);
  if (byTone === undefined) {
    byTone = new Map<string, GpuixTheme>();
    nativeThemes.set(t, byTone);
  }

  const key = `${tone}/${scale}`;
  const held = byTone.get(key);
  if (held !== undefined) return held;
  const built = composeNativeTheme(t, tone, scale);
  byTone.set(key, built);
  return built;
}

export const PICTURE_GROUND = "rgba(10,10,13,1)";

export const PICTURE_INK = "rgba(255,255,255,0.92)";

export const PICTURE_INK_MUTED = "rgba(255,255,255,0.6)";

export const PICTURE_KEYS: KbdColors = {
  fill: "rgba(255,255,255,0.1)",
  border: "rgba(255,255,255,0.22)",
  color: PICTURE_INK,
};

export const PICTURE_RULE = "rgba(255,255,255,0.16)";
export const PICTURE_HOVER = "rgba(255,255,255,0.12)";

const ELEVATION_INK = "rgba(0,0,0,0.55)";

export function elevatedShadow(): NonNullable<StyleDesc["boxShadow"]> {
  return { offsetX: 0, ...ELEVATION, color: ELEVATION_INK };
}
