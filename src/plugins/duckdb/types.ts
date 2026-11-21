import type { CellKind } from "./lib/cells";

export type DuckdbStatus = "ok" | "empty" | "done" | "failed" | "unsupported";

export type StatementKind = "read" | "write" | "other";

export interface ResultColumn {
  name: string;

  type: string;

  kind?: CellKind;
}

export interface LoadedColumn extends ResultColumn {
  arrowType: string;

  json: boolean;

  values: readonly unknown[];
}

export interface QueryFigure {
  status: DuckdbStatus;
  kind: StatementKind;

  sql: string;
  columns: ResultColumn[];

  rows: string[][];

  rowCount: number;

  handed: number;

  statements: number;
  elapsedMs: number;

  error: string;
}
