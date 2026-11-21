import { blocks, clipText, tableOf } from "../../core/lib/agent/toolText";
import { cellKindOf, isFigure } from "./cells";
import type { QueryFigure, ResultColumn } from "../types";

const statementsNoteOf = (figure: QueryFigure): string =>
  figure.statements <= 1
    ? ""
    : `the call held ${String(figure.statements)} statements: DuckDB ran them in order and these rows are the first result set the batch produced (a write's row count is not a result set), not the last`;

const DATABASE = "memory";

const statementOf = (sql: string): string =>
  clipText(sql.replace(/\s+/g, " ").trim(), 64);

function recordsOf(
  columns: readonly ResultColumn[],
  rows: readonly (readonly string[])[],
): Record<string, string>[] {
  return rows.map((row) =>
    Object.fromEntries(
      columns.map((column, index) => [column.name, row[index] ?? ""]),
    ),
  );
}

const carriedOf = (figure: QueryFigure): string =>
  figure.handed === figure.rowCount
    ? String(figure.rowCount)
    : `${String(figure.handed)} of ${String(figure.rowCount)}`;

export const gridTextOf = (
  columns: readonly ResultColumn[],
  rows: readonly (readonly string[])[],
): string => tableOf(recordsOf(columns, figuresToFarEdge(columns, rows)));

const columnWidth = (name: string, cells: readonly string[]): number =>
  cells.reduce((widest, cell) => Math.max(widest, cell.length), name.length);

function figuresToFarEdge(
  columns: readonly ResultColumn[],
  rows: readonly (readonly string[])[],
): string[][] {
  const widths = columns.map((column, at) =>
    isFigure(cellKindOf(column))
      ? columnWidth(
          column.name,
          rows.map((row) => row[at] ?? ""),
        )
      : 0,
  );

  return rows.map((row) =>
    row.map((cell, at) => {
      const width = widths[at] ?? 0;
      return width > 0 ? cell.padStart(width) : cell;
    }),
  );
}

const INTERVAL_NOTE =
  "an INTERVAL column reaches this client as its months only — the day and sub-day parts are dropped between the engine and here, so `3 mo` is not the whole value. Ask the engine instead: date_part('day', x), date_part('hour', x), or datediff('minute', a, b)";

const EMPTY_NOTE =
  "the statement ran and matched nothing: check the filter's exact value (a VARCHAR comparison is case-sensitive) or count the table itself with `select count(*) from <table>`";

const WRITE_EMPTY_NOTE =
  "the statement ran and changed no rows: the filter matched nothing, so check its exact value before running it again";

export function queryAnswerOf(figure: QueryFigure): string {
  if (figure.status === "failed" || figure.status === "unsupported")
    return blocks(figure.error);

  const hasInterval = figure.columns.some(
    (column) => column.type === "INTERVAL",
  );

  if (figure.status === "done")
    return blocks(
      statementsNoteOf(figure),
      figure.rows.length === 0 && figure.error === ""
        ? figure.kind === "write"
          ? WRITE_EMPTY_NOTE
          : EMPTY_NOTE
        : "",
    );

  if (figure.rows.length === 0)
    return blocks(
      statementsNoteOf(figure),
      figure.error !== ""
        ? figure.error
        : figure.kind === "write"
          ? WRITE_EMPTY_NOTE
          : EMPTY_NOTE,
    );

  return blocks(
    gridTextOf(figure.columns, figure.rows),

    statementsNoteOf(figure),
    hasInterval ? INTERVAL_NOTE : "",
  );
}
