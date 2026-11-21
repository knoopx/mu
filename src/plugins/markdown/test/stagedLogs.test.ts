import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { MARKDOWN_PAGE_ITEMS } from "./fixtures/markdown-page";

describe("the logs markdown stages", () => {
  checkStagedLogs([{ name: "markdown page", items: MARKDOWN_PAGE_ITEMS }]);
});
