import { useMemo, type JSX, type ReactNode } from "react";
import {
  hexToRgba,
  Icon,
  KbdBinding,
  Table,
  TableBody,
  TableNodeCell,
  TableRow,
  T,
  useAdwaita,
  type AdwaitaTheme,
  type IconName,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import {
  type ComposerPanelRow,
  type ComposerRowFigure,
  type ComposerSwatchSpec,
} from "./Composer";
import { composerPanelRowHeight } from "./rows";
import {
  figureInk,
  mutedText,
  panelCursorFill,
  rowQuietFill,
} from "../../lib/ui/theme";
import { rowChip } from "../../lib/ui/chips";
import { panelRowFrame } from "../../lib/composer/chrome";
import { figuresColumnWidthOf } from "../../lib/composer/panelColumns";
import { HAIRLINE } from "../../lib/ui/tokens";

export interface ComposerPanelShape {
  place: boolean;

  age: boolean;

  prose: boolean;

  check: boolean;
}

interface RowColumns {
  place: boolean;
  age: boolean;
  prose: boolean;
  check: boolean;
}

const NO_COLUMNS: RowColumns = {
  place: false,
  age: false,
  prose: false,
  check: false,
};

const placeOf = (row: OptionRow): string =>
  row.place !== undefined && row.place !== row.label ? row.place : "";

function columnsOf(row: ComposerPanelRow): RowColumns {
  if (row.kind === "command")
    return {
      ...NO_COLUMNS,
      prose: row.description !== undefined,
    };
  if (row.kind === "theme") return NO_COLUMNS;
  const trails = row.description !== undefined && row.description !== row.label;
  return {
    place: placeOf(row) !== "",
    age: trails && row.tabular === true,
    prose: trails && row.tabular !== true,
    check: row.picked === true,
  };
}

export function composerPanelShapeOf(
  rows: readonly ComposerPanelRow[],
): ComposerPanelShape {
  const shape: ComposerPanelShape = { ...NO_COLUMNS };
  for (const row of rows) {
    const columns = columnsOf(row);
    shape.place ||= columns.place;
    shape.age ||= columns.age;
    shape.prose ||= columns.prose;
    shape.check ||= columns.check;
  }
  return shape;
}

interface CellMeasure {
  mark: number;
  gap: number;
}

const cellMeasure = (t: AdwaitaTheme): CellMeasure => ({
  mark: t.control.compactIconSize,
  gap: t.control.listRowGap,
});

const ELLIPSIS: Partial<StyleDesc> = {
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  width: "100%",
  minWidth: 0,
};

const growOf = (fluid: boolean): number => (fluid ? 1 : 0);

const HOLD_CELL: Partial<StyleDesc> = { flexShrink: 0 };

const FLUID_SHRINK = 4;
const WORD_SHRINK = 1;

const fluidCell = (fluid: boolean): Partial<StyleDesc> => ({
  flexShrink: fluid ? FLUID_SHRINK : WORD_SHRINK,
});

function leadCell(
  t: AdwaitaTheme,
  measure: CellMeasure,
  key: string,
  args: {
    label: string;
    caption?: string;
    icon?: IconName;
    fluid: boolean;
    swatch?: ComposerSwatchSpec;
  },
): JSX.Element {
  return (
    <TableNodeCell
      key={key}
      grow={growOf(args.fluid)}
      style={fluidCell(args.fluid)}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: measure.gap,
          width: "100%",
          minWidth: 0,
        }}
      >
        {args.icon === undefined ? null : (
          <Icon
            name={args.icon}
            size={measure.mark}
            color={mutedText(t)}
            style={{ flexShrink: 0, userSelect: "none" }}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            minWidth: 0,
          }}
        >
          <T size="caption" color={t.color.text.primary} style={ELLIPSIS}>
            {args.label}
          </T>
          {args.caption === undefined ? null : (
            <T size="caption" color={mutedText(t)} style={ELLIPSIS}>
              {args.caption}
            </T>
          )}
        </div>
        {args.swatch === undefined ? null : swatchCell(t, args.swatch)}
      </div>
    </TableNodeCell>
  );
}

function wordsCell(
  t: AdwaitaTheme,
  key: string,
  args: { text: string; fluid: boolean },
): JSX.Element {
  if (args.text === "")
    return (
      <TableNodeCell key={key} grow={0}>
        {null}
      </TableNodeCell>
    );
  return (
    <TableNodeCell
      key={key}
      grow={growOf(args.fluid)}
      style={fluidCell(args.fluid)}
    >
      <text
        style={{
          ...ELLIPSIS,
          fontSize: t.type.caption,
          color: mutedText(t),
          userSelect: "none",
        }}
      >
        {args.text}
      </text>
    </TableNodeCell>
  );
}

function figuresRunCell(
  t: AdwaitaTheme,
  measure: CellMeasure,
  figures: readonly ComposerRowFigure[],
  width: number,
): JSX.Element {
  return (
    <TableNodeCell
      key="figures"
      grow={0}
      align="left"
      style={{ ...HOLD_CELL, width, flexBasis: width }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: measure.gap,
          width,
          minWidth: 0,
        }}
      >
        {figures.map((figure, at) => {
          const ink = figure.color ?? figureInk(t, figure.ink);
          const glyph = figure.glyphColor ?? ink;
          const chip = figure.chip === true && figure.text !== "";
          return (
            <div
              key={`figure-${String(at)}`}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: measure.gap,
                flexShrink: 0,
                ...(chip ? rowChip(t) : {}),
              }}
            >
              {figure.icon === undefined ? null : (
                <Icon
                  name={figure.icon}
                  size={measure.mark}
                  color={glyph}
                  style={{ flexShrink: 0, userSelect: "none" }}
                />
              )}
              {figure.kbd === undefined ? null : (
                <KbdBinding binding={figure.kbd} />
              )}
              {figure.text === "" ? null : (
                <text
                  style={{
                    fontSize: t.type.caption,
                    fontFamily: t.type.fontFamilyMono,
                    color: ink,
                    whiteSpace: "nowrap",
                    userSelect: "none",
                  }}
                >
                  {figure.text}
                </text>
              )}
            </div>
          );
        })}
      </div>
    </TableNodeCell>
  );
}

function trailCell(
  t: AdwaitaTheme,
  key: string,
  args: { text?: string; mono: boolean; fluid: boolean },
): JSX.Element {
  if (args.text === undefined || args.text === "")
    return (
      <TableNodeCell key={key} grow={0}>
        {null}
      </TableNodeCell>
    );
  return (
    <TableNodeCell
      key={key}
      grow={growOf(args.fluid)}
      align="right"
      style={fluidCell(args.fluid)}
    >
      <text
        style={{
          ...ELLIPSIS,
          fontSize: t.type.caption,
          ...(args.mono ? { fontFamily: t.type.fontFamilyMono } : {}),
          color: mutedText(t),
          textAlign: "right",
          userSelect: "none",
        }}
      >
        {args.text}
      </text>
    </TableNodeCell>
  );
}

function checkCell(
  t: AdwaitaTheme,
  measure: CellMeasure,
  key: string,
  picked: boolean,
): JSX.Element {
  return (
    <TableNodeCell key={key} grow={0} align="center" style={HOLD_CELL}>
      {picked ? (
        <Icon
          name="check"
          size={measure.mark}
          color={t.color.accent.base}
          style={{ userSelect: "none" }}
        />
      ) : null}
    </TableNodeCell>
  );
}

function swatchStrip(
  t: AdwaitaTheme,
  swatch: ComposerSwatchSpec,
  width: number | string,
  ink = false,
): StyleDesc {
  return {
    width,
    height: t.radius.xs,
    flexShrink: 0,
    borderRadius: t.radius.xs / 2,
    backgroundColor: ink ? hexToRgba(swatch.text, 0.75) : swatch.surface,
    pointerEvents: "none",
  };
}

function swatchCell(t: AdwaitaTheme, swatch: ComposerSwatchSpec): JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: t.space.xs,
        height: t.control.compactIconSize,
        flexShrink: 0,
        justifyContent: "center",
        paddingLeft: t.space.xs,
        paddingRight: t.space.xs,
        borderRadius: t.radius.xs,
        borderWidth: HAIRLINE,
        borderColor: hexToRgba(swatch.text, 0.34),
        backgroundColor: swatch.window,
        pointerEvents: "none",
      }}
    >
      <div style={swatchStrip(t, swatch, "100%")} />
      <div style={swatchStrip(t, swatch, "62%", true)} />
    </div>
  );
}

type ThemeRow = Extract<ComposerPanelRow, { kind: "theme" }>;
type CommandRow = Extract<ComposerPanelRow, { kind: "command" }>;
type OptionRow = Extract<ComposerPanelRow, { kind: "option" }>;

const column = (list: boolean, cell: ReactNode): ReactNode[] =>
  list ? [cell] : [];

// A row's figures are one cell of the list: the run stands in a single column,
// flush to its right edge so the last figure of every row lines up, each figure
// hugging its own words, and a row with fewer figures costs nothing.
const figureCells = (
  t: AdwaitaTheme,
  measure: CellMeasure,
  figures: readonly ComposerRowFigure[],
  run: number,
): ReactNode[] =>
  figures.length === 0 || run <= 0
    ? []
    : [figuresRunCell(t, measure, figures, run)];

function themeCells(
  t: AdwaitaTheme,
  measure: CellMeasure,
  row: ThemeRow,
): ReactNode[] {
  return [
    leadCell(t, measure, "lead", {
      label: row.label,
      fluid: true,
      swatch: row.swatch,
    }),
  ];
}

function commandCells(
  t: AdwaitaTheme,
  measure: CellMeasure,
  row: CommandRow,
  shape: ComposerPanelShape,
  run: number,
): ReactNode[] {
  return [
    leadCell(t, measure, "lead", {
      label: row.name,
      icon: row.icon,
      fluid: !shape.prose,
    }),
    ...column(
      shape.prose,
      wordsCell(t, "prose", { text: row.description ?? "", fluid: true }),
    ),
    ...figureCells(t, measure, row.figures ?? [], run),
  ];
}

function optionCells(
  t: AdwaitaTheme,
  measure: CellMeasure,
  row: OptionRow,
  shape: ComposerPanelShape,
  run: number,
): ReactNode[] {
  const described = row.description ?? "";
  const trails = row.description !== undefined && described !== row.label;
  const figures = row.figures ?? [];
  return [
    leadCell(t, measure, "lead", {
      label: row.label,
      caption:
        row.caption !== undefined && row.caption !== row.label
          ? row.caption
          : undefined,
      icon: row.icon,
      fluid: !shape.place && !shape.prose && !shape.age,
    }),
    ...column(
      shape.place,
      wordsCell(t, "place", { text: placeOf(row), fluid: true }),
    ),

    ...column(
      shape.prose,
      wordsCell(t, "prose", {
        text: row.tabular === true || !trails ? "" : described,
        fluid: shape.prose,
      }),
    ),
    ...column(
      shape.age,
      trailCell(t, "age", {
        text: row.tabular === true ? described : "",
        mono: true,
        fluid: !shape.prose && !shape.place,
      }),
    ),
    ...figureCells(t, measure, figures, run),
    ...column(shape.check, checkCell(t, measure, "check", row.picked === true)),
  ];
}

function rowCellsOf(
  t: AdwaitaTheme,
  measure: CellMeasure,
  row: ComposerPanelRow,
  shape: ComposerPanelShape,
  run: number,
): ReactNode[] {
  if (row.kind === "theme") return themeCells(t, measure, row);
  if (row.kind === "command") return commandCells(t, measure, row, shape, run);
  return optionCells(t, measure, row, shape, run);
}

export interface ComposerPanelTableProps {
  rows: readonly ComposerPanelRow[];

  shape: ComposerPanelShape;

  start: number;

  active: number;

  focused?: boolean;

  onPick: (row: ComposerPanelRow, index: number) => void;
}

export function ComposerPanelTable(
  props: ComposerPanelTableProps,
): JSX.Element {
  const t = useAdwaita();
  const measure = cellMeasure(t);

  // The figures column is the widest of every row's figures: a pass over the whole
  // band, so it rides the rows and not the paint that shows them.
  const run = useMemo(
    () => figuresColumnWidthOf(t, props.rows),
    [t, props.rows],
  );
  const focused = props.focused !== false;
  return (
    <Table frame="bare" density="compact" selection="accent">
      <TableBody>
        {props.rows.map((row, off) => {
          const index = props.start + off;
          const active = index === props.active;
          const plate = active ? panelCursorFill(t, focused) : "transparent";
          return (
            <TableRow
              key={row.key}
              selected={active}
              onSelect={() => props.onPick(row, index)}
              style={{
                ...panelRowFrame(t),

                backgroundColor: plate,
                // The table's own row lights up under the pointer; a panel row
                // does not, because only the click picks and the cursor's plate
                // is the row's only state.
                hover: { backgroundColor: plate },
                height: composerPanelRowHeight(t, row),
                flexShrink: 0,
              }}
            >
              {rowCellsOf(t, measure, row, props.shape, run)}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
