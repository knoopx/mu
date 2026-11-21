import { describe } from "vitest";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { PAGE_READ_ITEMS } from "./fixtures/page-read";

describe("the logs web-fetch stages", () => {
  checkStagedLogs([{ name: "page read", items: PAGE_READ_ITEMS }]);
});
