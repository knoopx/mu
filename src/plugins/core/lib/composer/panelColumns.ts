import type { AdwaitaTheme } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../components/composer/Composer";
import {
  kbdChordWidth,
  monoTextWidth,
  proportionalTextWidth,
} from "../ui/tokens";

const MIN_FIGURE = 24;

const MIN_COLUMN = 24;

const LIST_PANE_MAX_SHARE = 0.45;

const markColumn = (t: AdwaitaTheme): number =>
  t.control.compactIconSize + t.control.listRowGap;

const labelColumn = (t: AdwaitaTheme, chars: number): number =>
  Math.max(MIN_COLUMN, proportionalTextWidth(t, chars, t.type.caption));

// One figure is a glyph and the words beside it, and nothing more: it takes the
// room its own text needs, never a slot shared with the figures of other rows.
export function figureWidthOf(
  t: AdwaitaTheme,
  figure: ComposerRowFigure,
): number {
  const word =
    figure.text === ""
      ? 0
      : monoTextWidth(t, figure.text.length, t.type.caption);
  const plate = figure.chip === true ? t.space.sm * 2 : 0;
  const caps =
    figure.kbd === undefined ? 0 : kbdChordWidth(t, figure.kbd.length);
  return Math.max(
    MIN_FIGURE,
    (figure.icon === undefined ? 0 : markColumn(t)) + word + plate + caps,
  );
}

// A row's figures are one run: they stand side by side, hugging their own
// contents, and an absent figure costs nothing.
export function figuresRunWidthOf(
  t: AdwaitaTheme,
  figures: readonly ComposerRowFigure[],
): number {
  if (figures.length === 0) return 0;
  const gap = t.control.listRowGap;
  return (
    figures.reduce((sum, figure) => sum + figureWidthOf(t, figure), 0) +
    gap * (figures.length - 1)
  );
}

// The whole run is one column of the list, as wide as the widest run in it.
export function figuresColumnWidthOf(
  t: AdwaitaTheme,
  rows: readonly ComposerPanelRow[],
): number {
  let widest = 0;
  for (const row of rows) {
    if (row.kind !== "option" && row.kind !== "command") continue;
    widest = Math.max(widest, figuresRunWidthOf(t, row.figures ?? []));
  }
  return widest;
}

function leadOf(rows: readonly ComposerPanelRow[]): {
  chars: number;
  mark: boolean;
} {
  let chars = 0;
  let mark = false;
  for (const row of rows) {
    if (row.kind !== "option") continue;
    chars = Math.max(chars, row.label.length);
    mark ||= row.icon !== undefined;
  }
  return { chars, mark };
}

export interface PanelListFit {
  band?: number;
}

export function panelListWidthOf(
  t: AdwaitaTheme,
  rows: readonly ComposerPanelRow[],
  fit: PanelListFit = {},
): number {
  const gap = t.control.listRowGap;
  const lead = leadOf(rows);
  const figures = figuresColumnWidthOf(t, rows);

  const cells = [
    (lead.mark ? markColumn(t) : 0) + labelColumn(t, lead.chars),
    ...(figures > 0 ? [figures] : []),
  ];

  const fitted =
    t.space.sm * 2 +
    cells.reduce((sum, cell) => sum + cell, 0) +
    gap * (cells.length - 1);

  const ceiling =
    fit.band === undefined
      ? Number.MAX_SAFE_INTEGER
      : Math.round(fit.band * LIST_PANE_MAX_SHARE);
  const floor = Math.min(t.control.sidebarWidth, ceiling);
  return Math.min(Math.max(fitted, floor), ceiling);
}
