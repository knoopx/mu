import { CONTROL, type AdwaitaTheme, type TextSize } from "adwaita-gpuix";

export const ROW_HEIGHT = CONTROL.rowHeight;

export const denseRowHeight = (t: AdwaitaTheme): number =>
  Math.round(t.type.caption * 1.5);

export const ROW_LEAD = "caption" satisfies TextRole;

export const ROW_DETAIL = "micro" satisfies TextRole;

export const rowPadding = (t: AdwaitaTheme): number => t.space.xs;

export const rowLeadBox = (t: AdwaitaTheme): number =>
  ROW_HEIGHT - 2 * rowPadding(t);

export const rowDetailBox = (t: AdwaitaTheme): number =>
  Math.round((t.type[ROW_DETAIL] * rowLeadBox(t)) / t.type[ROW_LEAD]);

// A row that answers with a number over the move that made it states those
// figures larger than its own words: the number is body-sized, and the move
// under it keeps the size of a row's detail line.
export const FIGURE_LEAD = "body" satisfies TextRole;

export const FIGURE_DETAIL = "caption" satisfies TextRole;

export const figureLeadBox = (t: AdwaitaTheme): number =>
  lineBox(t, FIGURE_LEAD);

export const figureDetailBox = (t: AdwaitaTheme): number =>
  lineBox(t, FIGURE_DETAIL);

export const MONO_ADVANCE = 0.6;

export const monoTextWidth = (
  t: AdwaitaTheme,
  chars: number,
  size: number = t.type.caption,
): number => Math.ceil(chars * size * MONO_ADVANCE);

export const idColumn = (t: AdwaitaTheme, chars: number): number =>
  chars <= 0 ? 0 : monoTextWidth(t, chars, t.type.caption);

export const PROPORTIONAL_ADVANCE = 0.62;

const BADGE_INLINE_PAD = 12;

export const proportionalTextWidth = (
  t: AdwaitaTheme,
  chars: number,
  size: number = t.type.micro,
): number => Math.round(chars * size * PROPORTIONAL_ADVANCE);

export const proportionalCharsFor = (
  t: AdwaitaTheme,
  px: number,
  size: number = t.type.micro,
): number => Math.max(0, Math.floor(px / (size * PROPORTIONAL_ADVANCE)));

export const monoCharsFor = (
  t: AdwaitaTheme,
  px: number,
  size: number = t.type.caption,
): number => Math.max(0, Math.floor(px / (size * MONO_ADVANCE)));

export const badgeWidth = (t: AdwaitaTheme, chars: number): number =>
  proportionalTextWidth(t, chars) + BADGE_INLINE_PAD;

const PROSE_MAX_CHARS = 74;

export const proseMeasure = (
  t: AdwaitaTheme,
  chars: number = PROSE_MAX_CHARS,
): number => proportionalTextWidth(t, chars, t.type.body);

const LEADING = { body: 1.5, caption: 1.6, micro: 1.6 } as const;

const HEADING_LEADING = 1.3;

export type TextRole = keyof typeof LEADING;

export const leadingOf = (role: TextRole): number => LEADING[role];

export const lineBoxAt = (
  t: AdwaitaTheme,
  role: TextRole,
  size: number,
): number => Math.round(size * LEADING[role]);

export const lineBox = (t: AdwaitaTheme, role: TextRole): number =>
  lineBoxAt(t, role, t.type[role]);

export function headingLineBox(t: AdwaitaTheme, size: number): number {
  return Math.max(lineBox(t, "body"), Math.round(size * HEADING_LEADING));
}

export const codeLineBox = (
  t: AdwaitaTheme,
  size: number = t.type.caption,
): number => lineBoxAt(t, "caption", size);

export const emphasisWeight = (t: AdwaitaTheme): number =>
  t.type.weight.semibold;

export const titleWeight = (t: AdwaitaTheme): number => t.type.weight.semibold;

export const plainWeight = (t: AdwaitaTheme): number => t.type.weight.regular;

export const MARKER_GLYPH = CONTROL.compactIconSize;

export const INLINE_GLYPH = CONTROL.navIconSize;

export const STATE_GLYPH = 16;

export const MARK_LABEL_GAP = 8;

export const MARK_HANG = STATE_GLYPH + MARK_LABEL_GAP;

export const glyphForText = (textSize: number): number =>
  Math.round(textSize * 0.92);

export const figureGap = (t: AdwaitaTheme): number => t.space.sm;

export const HAIRLINE = CONTROL.dividerThickness;

export const METER_TRACK_WIDTH = 96;
export const METER_RULE_HEIGHT = 10;
export const METER_RULE_RADIUS = METER_RULE_HEIGHT / 2;

export const METER_MIN_FILL = 6;

export const METER_TRACK_REMAINDER = 2;

export const STATUS_DOT = 8;
export const STATUS_DOT_RADIUS = STATUS_DOT / 2;

export const PREVIEW_IMAGE_WIDTH = CONTROL.mediaTileWidth * 2;
export const PREVIEW_IMAGE_HEIGHT = CONTROL.mediaTileHeight * 2;

export const CHIP_PAD = 4;

export const TOOL_CHIP_PAD = 2;

export const TOOL_CHIP_FIGURE: TextSize = "caption";
export const TOOL_CHIP_LABEL: TextSize = "micro";

export const toolChipGlyph = (t: AdwaitaTheme): number =>
  glyphForText(t.type[TOOL_CHIP_FIGURE]);

export const PILL_HEIGHT = 22;

export const ROW_CHIP_HEIGHT = ROW_HEIGHT - CHIP_PAD;

const KBD_CAP = 16 + 2 * 3 + 2 * HAIRLINE;

export const kbdChordWidth = (t: AdwaitaTheme, keys: number): number =>
  keys <= 0
    ? 0
    : keys * KBD_CAP +
      (keys - 1) * (monoTextWidth(t, 1, t.type.micro) + 2 * t.space.xs);

export const ELEVATION = {
  offsetY: 8,
  blurRadius: 24,
  spreadRadius: -6,
} as const;
