import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import { DUCKDB_COMMAND } from "../../constants";
import { queryAnswerOf } from "../../lib/answer";
import type { QueryFigure } from "../../types";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

const CSV_SQL =
  "create table sales as select * from read_csv_auto('data/sales.csv')";

export const SALES_CSV: QueryFigure = {
  status: "ok",
  kind: "write",
  sql: CSV_SQL,

  columns: [{ name: "Count", type: "BIGINT" }],
  rows: [["214873"]],
  rowCount: 1,
  handed: 1,
  statements: 1,
  elapsedMs: 186,
  error: "",
};

const COUNT_SQL =
  "select count(*) as orders, round(sum(total), 2) as revenue from sales where sold >= date '2024-10-01'";

export const SALES_COUNT: QueryFigure = {
  status: "ok",
  kind: "read",
  sql: COUNT_SQL,
  columns: [
    { name: "orders", type: "BIGINT" },
    { name: "revenue", type: "DOUBLE" },
  ],
  rows: [["52140", "4310088.42"]],
  rowCount: 1,
  handed: 1,
  statements: 1,
  elapsedMs: 14,
  error: "",
};

const STORE_SQL = [
  "select store, region, count(*) as orders, round(sum(total), 2) as revenue",
  "from sales",
  "where sold >= date '2024-10-01'",
  "group by store, region",
  "order by revenue desc",
].join("\n");

const STORE_ROWS: string[][] = Array.from({ length: 50 }, (_unused, at) => {
  const rank = at + 1;
  const code = `S-${String(1_007 + rank * 7).padStart(4, "0")}`;
  const city = [
    "Barcelona",
    "Girona",
    "Valencia",
    "Madrid",
    "Sevilla",
    "Bilbao",
    "Zaragoza",
    "Palma",
    "Murcia",
    "Vigo",
  ][at % 10]!;
  const orders = String(Math.max(31, 3_140 - rank * 58));
  const revenue = (489_204.5 - rank * 8_412.13).toFixed(2);
  return [
    code,
    `${city} ${["nord", "litoral", "centro"][at % 3]}`,
    orders,
    revenue,
  ];
});

export const SALES_STORES: QueryFigure = {
  status: "ok",
  kind: "read",
  sql: STORE_SQL,
  columns: [
    { name: "store", type: "VARCHAR" },
    { name: "region", type: "VARCHAR" },
    { name: "orders", type: "BIGINT" },
    { name: "revenue", type: "DOUBLE" },
  ],
  rows: STORE_ROWS,
  rowCount: 214,
  handed: 50,
  statements: 1,
  elapsedMs: 31,
  error: "",
};

const TYPO_SQL = "select * from salez where region = 'Barcelona nord'";

export const SALES_TYPO: QueryFigure = {
  status: "failed",
  kind: "read",
  sql: TYPO_SQL,
  columns: [],
  rows: [],
  rowCount: 0,
  handed: 0,
  statements: 1,
  elapsedMs: 1,
  error:
    "Catalog Error: Table with name salez does not exist!\nDid you mean \"sales\"?\n\nLINE 1: select * from salez where region = 'Barcelona nord'\n                      ^",
};

const VIEW_SQL =
  "create or replace view last_quarter as select * from sales where sold >= date '2024-10-01'";

export const LAST_QUARTER_VIEW: QueryFigure = {
  status: "ok",
  kind: "write",
  sql: VIEW_SQL,
  columns: [{ name: "Count", type: "BIGINT" }],
  rows: [["1"]],
  rowCount: 1,
  handed: 1,
  statements: 1,
  elapsedMs: 6,
  error: "",
};

const CATALOG_SQL =
  "select table_name, estimated_size, column_count from duckdb_tables()";

export const SESSION_CATALOG: QueryFigure = {
  status: "ok",
  kind: "read",
  sql: CATALOG_SQL,
  columns: [
    { name: "table_name", type: "VARCHAR" },
    { name: "estimated_size", type: "BIGINT" },
    { name: "column_count", type: "BIGINT" },
  ],
  rows: [["sales", "214873", "5"]],
  rowCount: 1,
  handed: 1,
  statements: 1,
  elapsedMs: 4,
  error: "",
};

export const SQL_LAB_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-sql-1",
    "how many orders in data/sales.csv are from last quarter, and which store leads on revenue?",
    0,
  ),

  ran(
    "c-sql-csv",
    DUCKDB_COMMAND,
    { sql: CSV_SQL },
    queryAnswerOf(SALES_CSV),
    6_000,
    { details: SALES_CSV },
  ),
  ran(
    "c-sql-count",
    DUCKDB_COMMAND,
    { sql: COUNT_SQL },
    queryAnswerOf(SALES_COUNT),
    13_000,
    { details: SALES_COUNT },
  ),
  ran(
    "c-sql-stores",
    DUCKDB_COMMAND,
    { sql: STORE_SQL },
    queryAnswerOf(SALES_STORES),
    21_000,
    { details: SALES_STORES },
  ),

  ran(
    "c-sql-typo",
    DUCKDB_COMMAND,
    { sql: TYPO_SQL },
    queryAnswerOf(SALES_TYPO),
    27_000,
    { details: SALES_TYPO },
  ),
  ran(
    "c-sql-view",
    DUCKDB_COMMAND,
    { sql: VIEW_SQL },
    queryAnswerOf(LAST_QUARTER_VIEW),
    34_000,
    { details: LAST_QUARTER_VIEW },
  ),

  ran(
    "c-sql-catalog",
    DUCKDB_COMMAND,
    { sql: CATALOG_SQL },
    queryAnswerOf(SESSION_CATALOG),
    39_000,
    { details: SESSION_CATALOG },
  ),
  {
    ...answer(
      "a-sql-1",
      "52,140 orders last quarter, 4,310,088.42 in total, and `S-1014 Barcelona nord` leads it with 3,082 orders. The store grouping ran to 214 stores, so the answer carries the top 50 of them by revenue — the file is in the session as `sales`, and the quarter alone is now the view `last_quarter`, which is what I would query next month when the new export lands.",
    ),
    usage: usage(21_400, 2_880, 0, 1, 6),
  },
];
