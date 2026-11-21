import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { COMMAND_LENSES_ITEMS } from "./fixtures/command-lenses";

describe("the logs lenses stages", () => {
  checkStagedLogs([{ name: "command lenses", items: COMMAND_LENSES_ITEMS }]);
});
