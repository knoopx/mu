import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { SEARCH_WASM_ITEMS } from "./fixtures/web-search";

describe("the logs web-search stages", () => {
  checkStagedLogs([{ name: "web search", items: SEARCH_WASM_ITEMS }]);
});
