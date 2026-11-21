import {
  detailList,
  detailNumber,
  detailStrings,
  detailText,
  detailWord,
  detailsAs,
  figureOf,
} from "../../core/lib/agent/toolDetails";
import { countLabel } from "../../core/lib/utils/measures";
import { ownsCommand } from "../../core/lib/agent/toolNames";
import { DUCKDB_TOOLS, MAX_ROWS_DRAWN } from "../constants";
import type {
  DuckdbStatus,
  QueryFigure,
  ResultColumn,
  StatementKind,
} from "../types";
import { gridTextOf } from "./answer";

const STATUSES: readonly DuckdbStatus[] = [
  "ok",
  "empty",
  "done",
  "failed",
  "unsupported",
];

const KINDS: readonly StatementKind[] = ["read", "write", "other"];

export const isDuckdbCommand = (name: string): boolean =>
  ownsCommand(DUCKDB_TOOLS, name);

function columnsOf(value: unknown): ResultColumn[] {
  return detailList<unknown>(value).map((entry) => {
    const column = detailsAs<ResultColumn>(entry);
    return {
      name: detailText(column?.name),
      type: detailText(column?.type),
    };
  });
}

export function duckdbViewOf(details: unknown): QueryFigure | null {
  return figureOf(details, STATUSES, (figure: QueryFigure) => ({
    kind: detailWord(figure.kind, KINDS, "other") ?? "other",
    sql: detailText(figure.sql),
    columns: columnsOf(figure.columns),
    rows: detailList<unknown>(figure.rows).map((row) => detailStrings(row)),
    rowCount: detailNumber(figure.rowCount),
    handed: detailNumber(figure.handed),
    statements: detailNumber(figure.statements),
    elapsedMs: detailNumber(figure.elapsedMs),
    error: detailText(figure.error),
  }));
}

export function duckdbGridOf(figure: QueryFigure): string {
  if (figure.rows.length === 0) return "";
  return gridTextOf(figure.columns, figure.rows.slice(0, MAX_ROWS_DRAWN));
}

export function duckdbChipsOf(figure: QueryFigure): readonly {
  label: string;
  value: string;
}[] {
  return [
    { label: "kind", value: figure.kind },
    {
      label: "rows",
      value:
        figure.handed === figure.rowCount
          ? countLabel(figure.rowCount)
          : `${String(figure.handed)} of ${countLabel(figure.rowCount)}`,
    },
    { label: "columns", value: String(figure.columns.length) },
    { label: "ms", value: String(figure.elapsedMs) },
    ...(figure.statements > 1
      ? [{ label: "statements", value: String(figure.statements) }]
      : []),
  ];
}
