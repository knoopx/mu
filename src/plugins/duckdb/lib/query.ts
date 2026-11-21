import {
  DEFAULT_ROW_LIMIT,
  MAX_ERROR_CHARS,
  MAX_ROW_LIMIT,
  MAX_SQL_CHARS,
} from "../constants";
import type { DuckdbStatus, QueryFigure } from "../types";
import { EngineUnavailable, sessionDatabase } from "./engine";
import { columnsOf, gridOf, shapeOf } from "./rows";
import { statementKindOf, statementPartsOf } from "./sql";

export function refusalOf(sql: string): string {
  const clean = sql.trim();
  if (clean === "") return "no statement was given";
  if (clean.length > MAX_SQL_CHARS)
    return `a statement is at most ${String(MAX_SQL_CHARS)} characters, and this one is ${String(clean.length)} — read a data file with read_csv_auto/read_parquet/read_json_auto instead of writing its values into SQL`;
  return "";
}

function errorTextOf(error: unknown): string {
  const text =
    error instanceof Error
      ? error.message
      : String(error).replace(/^error:\s*/i, "");
  const clean = text.replace(/\s+$/, "");
  return clean.length <= MAX_ERROR_CHARS
    ? clean
    : `${clean.slice(0, MAX_ERROR_CHARS)}…`;
}

const emptyFigure = (
  sql: string,
  error: string,
  status: DuckdbStatus,
): QueryFigure => ({
  status,
  kind: statementKindOf(sql),
  sql: sql.trim(),
  columns: [],
  rows: [],
  rowCount: 0,
  handed: 0,
  statements: statementPartsOf(sql).length,
  elapsedMs: 0,
  error,
});

export async function runQuery(
  sql: string,
  maxRows: number | undefined,
): Promise<QueryFigure> {
  const refused = refusalOf(sql);
  if (refused !== "") return emptyFigure(sql, refused, "failed");

  const limit = Math.max(
    1,
    Math.min(MAX_ROW_LIMIT, maxRows ?? DEFAULT_ROW_LIMIT),
  );

  let connection: Awaited<ReturnType<typeof sessionDatabase>>["connection"];
  try {
    ({ connection } = await sessionDatabase());
  } catch (error) {
    return emptyFigure(
      sql,
      error instanceof EngineUnavailable
        ? error.message
        : `the database engine could not be started: ${errorTextOf(error)}`,
      error instanceof EngineUnavailable ? "unsupported" : "failed",
    );
  }

  const started = performance.now();
  let table: ReturnType<typeof connection.query>;
  try {
    table = connection.query(sql);
  } catch (error) {
    return {
      ...emptyFigure(sql, errorTextOf(error), "failed"),
      elapsedMs: Math.max(0, Math.round(performance.now() - started)),
    };
  }
  const elapsedMs = Math.max(0, Math.round(performance.now() - started));

  const columns = columnsOf(table);
  const rows = gridOf(columns, limit);
  const rowCount = table.numRows;

  return {
    status:
      columns.length === 0
        ? "done"
        : rowCount === 0
          ? "empty"
          : rows.length === 0
            ? "empty"
            : "ok",
    kind: statementKindOf(sql),
    sql: sql.trim(),
    columns: shapeOf(columns),
    rows,
    rowCount,
    handed: rows.length,
    statements: statementPartsOf(sql).length,
    elapsedMs,
    error: "",
  };
}
