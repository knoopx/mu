import { memo, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import {
  T,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  hexToRgba,
  useAdwaita,
  type AdwaitaTheme,
} from "adwaita-gpuix";
import { gridColumnsOf, gridRowsOf } from "../lib/lenses/grid";

/** The grid stands inside a band the row already drew, so it wears no frame of
 *  its own and keeps its edges flush with the band's. */
const bandFlush: Partial<StyleDesc> = {
  paddingLeft: 0,
  paddingRight: 0,
  borderRadius: 0,
};

/** The grid answers the eye and nothing else.
 *
 *  The library row lights up under the pointer whatever it answers, which is
 *  right for a row a panel picks and wrong for a grid a lens read: the grid is
 *  the program's own output standing on the page, with no click behind it, and
 *  a row that brightens as the mouse crosses it promises a pick that never
 *  comes. So the grid says so in the paint — no hover fill, no press fill — and
 *  hands the row no handler at all. */
const inertRow: Partial<StyleDesc> = {
  hover: undefined,
  active: undefined,
};

/** The cell's own measure: the family and the size the cell is printed in, so
 *  the table measures the column in the same advances it will draw.
 *
 *  A table prints its values at the reading size, which is right for the words a
 *  person wrote and too big for what a program printed: the grid then outshouts
 *  the caption over it and spends a column's width on four letters of a word.
 *  The grid is set in the caption size the rest of the transcript prints program
 *  output in, which is also the size its own header words stand at, so a column
 *  measures the header and its cells against the same advance. */
const monoCell = (t: AdwaitaTheme): Partial<StyleDesc> => ({
  fontFamily: t.type.fontFamilyMono,
  fontSize: t.type.caption,
});

/** The ink of a cell: program output, so an id, a byte count and a path keep the
 *  face and the size they were printed at. The grid lines the columns up on its
 *  own now; the mono family is left for reading a hash and a size character for
 *  character. */
const monoInk = (t: AdwaitaTheme): Partial<StyleDesc> => ({
  ...monoCell(t),
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  width: "100%",
});

export interface GridTableProps {
  head: readonly string[];

  rows: readonly (readonly string[])[];

  /** jake's Card: the header wears a band, and every other row a shade. */
  card?: boolean;

  /** The first column is a row index: faint ink, lined up on its last digit. */
  index?: boolean;

  /** Whether the header band stands over the columns. A record or a list of
   *  plain values has none; a named grid wears one, which is the default. */
  header?: boolean;
}

/** A grid a lens read — a header and the rows under it — drawn as the data grid
 *  it is: one column per header word, the columns the same width down the whole
 *  grid, and figures lined up on their last digit.
 *
 *  Setting the grid as text aligned the columns only while the line stayed
 *  shorter than the row it was drawn in; a wide text column, which is what a
 *  commit message or a command line is, pushed every column after it past the
 *  edge and the row lost them. A grid lays its columns out in the width it has,
 *  so the last column stands where it was told and a cell too long for its
 *  column is cut to that column alone. */
export const GridTable = memo(function GridTable({
  head,
  rows,
  card = false,
  index = false,
  header = true,
}: GridTableProps): JSX.Element | null {
  const t = useAdwaita();

  if (rows.length === 0) return null;

  const columns = gridColumnsOf(head, rows);
  const cells = gridRowsOf(head, rows);
  const mono = monoCell(t);
  const ink = monoInk(t);
  const faint = { ...ink, color: t.color.text.dim };
  const align = (at: number): "right" | "left" =>
    (index && at === 0) || columns[at]?.figure === true ? "right" : "left";
  const showHeader = header && head.length > 0;

  return (
    <Table
      frame="bare"
      density="compact"
      style={{ flexShrink: 0, minWidth: 0 }}
    >
      {/* The header is the grid's own label over the column, in the face the app
          names its columns in; what stands under it is what the program printed. */}
      {showHeader ? (
        <TableHeader
          style={
            card
              ? {
                  ...bandFlush,
                  backgroundColor: hexToRgba(t.color.text.primary, 0.08),
                }
              : bandFlush
          }
        >
          {columns.map((column, at) => (
            <TableHead key={`head-${String(at)}`} align={align(at)}>
              {column.head}
            </TableHead>
          ))}
        </TableHeader>
      ) : null}
      <TableBody zebra={card}>
        {cells.map((row, index) => (
          <TableRow
            key={`row-${String(index)}`}
            style={{
              ...bandFlush,
              ...inertRow,
              ...(index === cells.length - 1 ? { borderBottomWidth: 0 } : {}),
            }}
          >
            {row.map((cell, at) => (
              <TableCell
                key={`cell-${String(index)}-${String(at)}`}
                align={align(at)}
                style={mono}
              >
                <T style={index && at === 0 ? faint : ink}>{cell}</T>
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
});
