import { MONO_ADVANCE, PROPORTIONAL_ADVANCE } from "../../core/lib/ui/tokens";

export interface RowBudget {
  paneHeight: number;

  row: number;

  header: number;
}

export interface Rows {
  gridHeight: number;

  gridLines: number;
}

export function paneRowsOf(budget: RowBudget): Rows {
  const gridHeight = Math.max(0, budget.paneHeight);
  const row = Math.max(1, budget.row);
  const underHeader = gridHeight - Math.max(0, budget.header);
  return {
    gridHeight,
    gridLines: Math.max(0, Math.floor(underHeader / row)),
  };
}

export function gridBandOf(args: {
  gridHeight: number;
  header: number;
  row: number;
  lines: number;
}): number {
  const needed =
    Math.max(0, args.header) + Math.max(0, args.lines) * Math.max(0, args.row);
  return Math.min(Math.max(0, args.gridHeight), needed);
}

export const MIN_COLUMN = 24;

export interface GridExtent {
  columns: string[];

  rows: string[][];

  headSize: number;

  valueSize: number;

  gap: number;

  padX: number;

  mono?: readonly boolean[];
}

export const tableWidthOf = (extent: GridExtent): number => {
  const advance = (at: number): number =>
    extent.mono?.[at] === false ? PROPORTIONAL_ADVANCE : MONO_ADVANCE;

  const ink = (chars: number, size: number, at: number): number =>
    Math.ceil(chars * size * advance(at));

  let columns = 0;
  for (const [at, name] of extent.columns.entries()) {
    let widest = ink(name.length, extent.headSize, at);
    for (const row of extent.rows)
      widest = Math.max(
        widest,
        ink((row[at] ?? "").length, extent.valueSize, at),
      );
    columns += Math.max(MIN_COLUMN, widest);
  }

  const gaps =
    extent.columns.length > 1 ? extent.gap * (extent.columns.length - 1) : 0;
  return columns + gaps + extent.padX * 2;
};

export interface BodyCost {
  row: number;

  header: number;

  line: number;

  lines: number;
}

export const bodyHeightOf = (cost: BodyCost): number =>
  cost.lines > 0 ? cost.header + cost.lines * cost.row : cost.line;
