import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { SYMBOL_JUMP_ITEMS } from "./fixtures/symbol-jump";

describe("the logs symbols stages", () => {
  checkStagedLogs([{ name: "symbol jump", items: SYMBOL_JUMP_ITEMS }]);
});
