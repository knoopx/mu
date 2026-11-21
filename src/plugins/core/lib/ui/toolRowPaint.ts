import {
  type AdwaitaTheme,
  type BadgeVariant,
  type IconName,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { mutedText, rowActiveFill, rowHoverFill } from "./theme";
import {
  FIGURE_DETAIL,
  FIGURE_LEAD,
  HAIRLINE,
  MARK_HANG,
  METER_MIN_FILL,
  METER_TRACK_REMAINDER,
  METER_TRACK_WIDTH,
  TOOL_CHIP_PAD,
  badgeWidth,
  figureGap,
  idColumn,
  monoTextWidth,
  rowLeadBox,
  rowPadding,
} from "./tokens";
import { toolEllipsis, toolGapColumn, toolLine } from "./toolRows";

export type ToolRowTone = "neutral" | "accent" | "ok" | "warn" | "bad";

export interface ToolRowMeter {
  score: number;
  worst: number;
}

export interface ToolRowCell {
  label: string;
  value: string;
}

export interface ToolRowFile {
  path: string;

  line?: number;

  on?: "primary" | "secondary";
}

export interface ToolRowSource {
  lines: readonly string[];

  at: number;
}

// The mark a row is recognised by: the picture its own source publishes, and
// when that source publishes none, the letters or glyph made of the row's data.
// A mark is drawn as a disc, so it reads as a mark rather than a clipped photo;
// a photograph keeps the square corner a card gives its pictures.
export interface ToolRowCover {
  src?: string;

  glyph?: IconName;

  mark?: string;

  shape?: "square" | "disc";

  // The side of the mark, in pixels: the default when a row identifies its thing,
  // larger where the picture is the thing — the sleeve of the record a track sits
  // on, which a listener recognises as a picture and not as a mark.
  size?: number;
}

// A row can state its figure as a stack instead of one trailing word: the number
// it answers with on the lead line, and the move that made it under the number,
// drawn in the row's tone. Both lines are measured mono, so a column of figures
// closes on one edge however long the numbers are.
export interface ToolRowFigure {
  lead: string;

  detail: string;
}

export interface ToolPaintRow {
  key: string;

  id?: string;
  primary: string;
  secondary: string;
  badge: string;

  primaryMuted?: boolean;

  file?: ToolRowFile;
  tone?: ToolRowTone;
  meter?: ToolRowMeter | null;
  members?: readonly string[];

  source?: ToolRowSource;
  trailing?: string;

  figure?: ToolRowFigure | null;

  cover?: ToolRowCover;

  // A badge that names the row instead of measuring it — the venue a listing
  // trades on, the kind of a record — can stand in the lead line right after the
  // row's own words, where a reader meets it before any figure. By default the
  // badge sits with the figures.
  badgeOn?: "figures" | "lead";

  figureAnchor?: "line" | "row";
}

export interface ToolPaintSection {
  title: string;
  rows: readonly ToolPaintRow[];
}

export const sectionOf = (
  title: string,
  rows: readonly ToolPaintRow[],
): ToolPaintSection[] => (rows.length === 0 ? [] : [{ title, rows }]);

// A row's key is how a reader, and the screen, tell one row from the next. The
// fields that name a row can repeat — the same ticker held at two brokers is two
// rows, priced by one listing — so a key is built from every naming field at once,
// and a whole repeat is numbered instead of sharing a key with the row before it.
export type RowKey = (names: readonly string[]) => string;

export const rowKeysOf = (): RowKey => {
  const times = new Map<string, number>();

  return (names) => {
    const key = names
      .map((name) => name.trim())
      .filter((name) => name !== "")
      .join("-");
    const seen = (times.get(key) ?? 0) + 1;
    times.set(key, seen);
    return seen === 1 ? key : `${key}-${String(seen)}`;
  };
};

export const toolCellOf = (
  cells: readonly ToolRowCell[],
  label: string,
): string => cells.find((cell) => cell.label === label)?.value ?? "";

export const chip = (
  label: string,
  value: string | number | null | undefined,
): ToolRowCell[] => {
  if (value === null || value === undefined) return [];
  if (typeof value === "number" && !Number.isFinite(value)) return [];
  const text = String(value).trim();
  return text === "" ? [] : [{ label, value: text }];
};

export const chipWhen = (
  on: boolean,
  label: string,
  value: string | number,
): ToolRowCell[] => (on ? chip(label, value) : []);

export function toolToneColor(t: AdwaitaTheme, tone: ToolRowTone): string {
  if (tone === "bad") return t.color.functional.destructive;
  if (tone === "warn") return t.color.functional.warning;
  if (tone === "ok") return t.color.functional.success;
  if (tone === "accent") return t.color.accent.base;
  return mutedText(t);
}

const BADGE_OF_TONE: Readonly<Record<ToolRowTone, BadgeVariant>> = {
  bad: "destructive",
  warn: "warning",
  ok: "success",
  accent: "default",
  neutral: "outline",
};

export const toolBadgeVariant = (
  badge: string,
  variants: Readonly<Record<string, BadgeVariant>>,
  tone: ToolRowTone = "neutral",
): BadgeVariant => variants[badge.trim().toLowerCase()] ?? BADGE_OF_TONE[tone];

const TONE_OF_STATUS: Readonly<Record<string, ToolRowTone>> = {
  failed: "bad",
  unsupported: "bad",
  "not-found": "warn",
  blocked: "warn",
  "no-results": "neutral",
  none: "ok",
};

const ICON_OF_STATUS: Readonly<Record<string, IconName>> = {
  failed: "close",
  unsupported: "warning",
  "not-found": "search",
  "no-results": "search",
  blocked: "shield",
  none: "check",
};

export const toolStatusTone = (
  status: string,
  extras: Readonly<Record<string, ToolRowTone>> = {},
): ToolRowTone => extras[status] ?? TONE_OF_STATUS[status] ?? "neutral";

export const toolStatusIcon = (
  status: string,
  extras: Readonly<Record<string, IconName>> = {},
): IconName => extras[status] ?? ICON_OF_STATUS[status] ?? "info";

const ID_MAX = 13;

export const toolIdText = (key: string): string =>
  key.length <= ID_MAX ? key : `${key.slice(0, ID_MAX)}…`;

export const toolChipLine = (t: AdwaitaTheme): StyleDesc => ({
  ...toolLine(t),
  flexWrap: "wrap",
  gap: t.space.xs,
  paddingTop: 0,
});

export const toolChip = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.xs,
  paddingLeft: t.space.xs + TOOL_CHIP_PAD,
  paddingRight: t.space.xs + TOOL_CHIP_PAD,
  paddingTop: TOOL_CHIP_PAD,
  paddingBottom: TOOL_CHIP_PAD,
  borderRadius: t.radius.sm,
  borderWidth: HAIRLINE,
  borderColor: t.color.divider.faint,
  backgroundColor: t.color.surface.button,
  flexShrink: 0,
});

export interface ToolRowFigureColumns {
  cover: number;
  id: number;

  badge: number;
  meter: number;
  figure: number;
  trailing: number;
}

export const ROW_COVER = 36;

// The lead line carries a badge inline, so its own words pay for the gap between
// them and the badge.
export const LEAD_BADGE_GAP = 6;

export const toolBadgeInLead = (row: ToolPaintRow): boolean =>
  row.badgeOn === "lead" && row.badge.trim() !== "";

export function figureColumnsOf(
  rows: readonly ToolPaintRow[],
  t: AdwaitaTheme,
): ToolRowFigureColumns {
  let cover = 0;
  let idChars = 0;
  let badgeChars = 0;
  let trailingChars = 0;
  let meter = 0;
  let figureLeadChars = 0;
  let figureDetailChars = 0;
  for (const row of rows) {
    if (row.cover !== undefined)
      cover = Math.max(cover, row.cover.size ?? ROW_COVER);
    idChars = Math.max(idChars, toolIdText(row.id ?? "").trim().length);
    if (!toolBadgeInLead(row))
      badgeChars = Math.max(badgeChars, row.badge.trim().length);
    trailingChars = Math.max(trailingChars, (row.trailing ?? "").trim().length);
    if (row.meter !== null && row.meter !== undefined)
      meter = METER_TRACK_WIDTH;

    const figure = row.figure;
    if (figure !== null && figure !== undefined) {
      figureLeadChars = Math.max(figureLeadChars, figure.lead.trim().length);
      figureDetailChars = Math.max(
        figureDetailChars,
        figure.detail.trim().length,
      );
    }
  }
  return {
    cover,
    id: idColumn(t, idChars),
    badge: badgeChars === 0 ? 0 : badgeWidth(t, badgeChars),
    meter,
    figure:
      figureLeadChars === 0 && figureDetailChars === 0
        ? 0
        : Math.max(
            monoTextWidth(t, figureLeadChars, t.type[FIGURE_LEAD]),
            monoTextWidth(t, figureDetailChars, t.type[FIGURE_DETAIL]),
          ),
    trailing:
      trailingChars === 0 ? 0 : monoTextWidth(t, trailingChars, t.type.micro),
  };
}

export const toolFigureRow = (t: AdwaitaTheme, height: number): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: figureGap(t),
  height,
  flexShrink: 0,
});

export type ToolFigureAlign = "start" | "end";

export const toolFigureSlot = (
  width: number,
  align: ToolFigureAlign = "start",
): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: align === "end" ? "flex-end" : "flex-start",
  width,
  flexShrink: 0,
});

export function toolDataRow(
  t: AdwaitaTheme,
  first: boolean,
  responds = true,
): StyleDesc {
  const pad = rowPadding(t);
  const row: StyleDesc = {
    ...toolLine(t),

    minHeight: rowLeadBox(t),
    gap: t.space.md,
    paddingTop: pad,
    paddingBottom: pad,

    marginLeft: -MARK_HANG,
    marginRight: -t.space.sm,
    paddingLeft: MARK_HANG,
    paddingRight: t.space.sm,
    borderTopWidth: first ? 0 : HAIRLINE,

    borderColor: t.color.divider.default,
  };
  return responds
    ? {
        ...row,
        hover: { backgroundColor: rowHoverFill(t) },
        active: { backgroundColor: rowActiveFill(t) },
      }
    : row;
}

export const toolKeyColumn = (width: number): StyleDesc => ({
  width,
  flexShrink: 0,
  display: "flex",
  flexDirection: "row",
  // The id column is measured mono, so its rows close on one edge: an id of
  // four letters and an id of nine end at the same x.
  justifyContent: "flex-end",
  pointerEvents: "none",
});

export const toolIdInk = (t: AdwaitaTheme): StyleDesc => ({
  fontFamily: t.type.fontFamilyMono,
  flexShrink: 0,
  ...toolEllipsis,
});

// The row's lead line, when it carries a badge inline: its words, then the badge.
export const toolLeadLine = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: LEAD_BADGE_GAP,
  minWidth: 0,
});

// The figure stack closes on the card's content edge, so its lines set
// themselves against that edge.
export const toolFigureStack = (): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  gap: 0,
  alignItems: "flex-end",
  minWidth: 0,
});

export const toolBodyStack = (t: AdwaitaTheme): StyleDesc => ({
  ...toolGapColumn(t),
  flexShrink: 0,
});

export const toolRowListColumn = (): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  gap: 0,
  minWidth: 0,
  flexShrink: 0,
});

export const toolPlateStack = (t: AdwaitaTheme): StyleDesc => ({
  ...toolGapColumn(t),
  paddingRight: 0,
  flexShrink: 0,
});

export const meterFill = (meter: ToolRowMeter): number => {
  if (meter.worst <= 0) return 0;
  const room = METER_TRACK_WIDTH - METER_TRACK_REMAINDER;
  return Math.min(
    room,
    Math.max(
      METER_MIN_FILL,
      Math.round(Math.min(1, meter.score / meter.worst) * room),
    ),
  );
};
