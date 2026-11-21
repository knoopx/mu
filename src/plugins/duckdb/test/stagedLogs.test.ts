import { describe } from "vitest";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { SQL_LAB_ITEMS } from "./fixtures/sql-lab";

describe("the logs duckdb stages", () => {
  checkStagedLogs([{ name: "sql lab", items: SQL_LAB_ITEMS }]);
});
