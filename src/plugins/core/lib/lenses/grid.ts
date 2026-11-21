import { numOf, sizeToBytesOf } from "./text";

/**
 * One column of a grid the lens read: what its header says, and whether what
 * stands under it is a figure.
 */
export interface GridColumn {
  head: string;

  /** Every filled cell of the column reads as a number or a size, so the column
   *  is lined up on its last digit rather than its first. A column whose header
   *  says `%CPU` and whose cells are `0.0` is a column of figures whatever the
   *  header is called, and this is the only way to know: the reading that made
   *  the grid never said what kind of thing each column holds. */
  figure: boolean;
}

const filled = (cell: string): boolean => cell.trim() !== "";

/** A cell the eye expects to line up on the point: a plain number, or a number
 *  with a size on it, which is how `df` and `ls -lh` print the same figure. */
const isFigure = (cell: string): boolean =>
  numOf(cell) !== null || sizeToBytesOf(cell) !== null;

export function gridColumnsOf(
  head: readonly string[],
  rows: readonly (readonly string[])[],
): GridColumn[] {
  return head.map((name, column) => {
    const cells = rows.map((row) => row[column] ?? "").filter(filled);
    return { head: name, figure: cells.length > 0 && cells.every(isFigure) };
  });
}

/** The grid's rows, each one as long as its header.
 *
 *  A command pads its last column away, and a line that ran short leaves the
 *  cells behind it missing; a grid drawn from such a row would slide the cells
 *  that are there left into their neighbour's column. The header is the grid's
 *  measure, so every row is given the cells it is short. */
export function gridRowsOf(
  head: readonly string[],
  rows: readonly (readonly string[])[],
): string[][] {
  return rows.map((row) => head.map((_, column) => row[column] ?? ""));
}
