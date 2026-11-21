import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DEFAULT_ROW_LIMIT,
  DUCKDB_LABEL,
  DUCKDB_TOOL,
  MAX_ROW_LIMIT,
  MAX_SQL_CHARS,
} from "../constants";
import { queryAnswerOf } from "../lib/answer";
import { runQuery } from "../lib/query";
import type { QueryFigure } from "../types";
import { DATA_TOOLSET } from "../constants";

const Parameters = Type.Object({
  sql: Type.String({
    minLength: 1,
    maxLength: MAX_SQL_CHARS,
    description:
      "The SQL, run as written. Statements separated by ';' run in order, and the answer carries the first " +
      "result set the batch produced. A write returns a row count, so the rows in the answer are not " +
      "necessarily the last statement's.",
  }),

  max_rows: Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_ROW_LIMIT,
      description:
        `The rows the answer may carry (default ${String(DEFAULT_ROW_LIMIT)}, maximum ${String(MAX_ROW_LIMIT)}). ` +
        "This limits the answer, not the statement, and the answer states both counts.",
    }),
  ),
});

export const duckdbTool: PluginTool<typeof Parameters, QueryFigure> = {
  name: DUCKDB_TOOL,
  toolsets: [DATA_TOOLSET],
  icon: "database",
  label: DUCKDB_LABEL,
  description:
    "Runs one SQL statement against the session's database, and answers with the rows. The " +
    "SQL runs as " +
    "written, so you can query, join, aggregate, create and change tables, and read files directly with " +
    "`read_csv_auto('data/sales.csv')`, `read_parquet(…)` or `read_json_auto(…)`. Ask " +
    "`select table_name from duckdb_tables()` to see what tables exist, and use `duckdb_views()` and " +
    "`duckdb_columns()` for views and columns. Save work with `attach 'lab.duckdb' as lab` or " +
    "`copy (…) to 'out.csv'`. The database starts empty, and an attached file is what " +
    "survives it. The answer gives the row count the query produced and the rows it carries, so a cut " +
    "reads as a cut, for example `20 of 9812 rows`. A failed statement returns the database's own " +
    "message. One batch at a time.",
  promptSnippet:
    "Run SQL over files and tables, list the tables with duckdb_tables(), and save with ATTACH",
  promptGuidelines: [
    "Use `duckdb` for tabular work: counting, joining, aggregating, reshaping. Read the data with SQL instead of loading a file into context and doing the arithmetic by hand.",
    "Read a file where it is: `create table sales as select * from read_csv_auto('data/sales.csv')`. The same works with read_parquet and read_json_auto, which read the delimiter, the header and the column types for you.",
    "Ask the database what it holds: `select table_name, estimated_size from duckdb_tables()`, with duckdb_views() and duckdb_columns() beside it. A table created by ATTACH or COPY appears in that answer.",
    "The database starts empty, so save what must survive with `attach 'lab.duckdb' as lab` or `copy (…) to 'x.parquet'`.",
    "A figure like `50 of 9812 rows` is a cut, so put the aggregate in the SQL, or raise max_rows on purpose.",
    "ATTACH, COPY … TO and INSTALL write to disk, and a statement that changes the database is not undone.",
    "An INTERVAL column arrives as months, so use date_part or datediff for the rest.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const figure = await runQuery(
      params.sql,
      params.max_rows === undefined ? undefined : params.max_rows,
    );

    // The answer states the whole grid it leaves, and the log draws it from the
    // same text the model reads.
    return toolResult(queryAnswerOf(figure), figure);
  },
};
