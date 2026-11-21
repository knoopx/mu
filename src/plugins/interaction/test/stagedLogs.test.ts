import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { ASK_FORK_ITEMS } from "./fixtures/ask-fork";

describe("the logs interaction stages", () => {
  checkStagedLogs([{ name: "ask fork", items: ASK_FORK_ITEMS }]);
});
