import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const DUCKDB_TOOL = "duckdb";
export const DUCKDB_LABEL = "DuckDB";

export const DUCKDB_TOOLS: readonly string[] = [DUCKDB_TOOL];

export const MAX_SQL_CHARS = 20_000;

export const DEFAULT_ROW_LIMIT = 50;

export const MAX_ROW_LIMIT = 500;

export const MAX_ROWS_DRAWN = 12;

export const MAX_CELL_CHARS = 160;

export const MAX_VALUE_DEPTH = 3;

export const MAX_VALUE_ITEMS = 6;

export const MAX_ERROR_CHARS = 1_200;

export const DATA_TOOLSET: ToolsetRef = {
  name: "data",
  summary: "Run SQL over files and tables, and answer with the rows",
};
