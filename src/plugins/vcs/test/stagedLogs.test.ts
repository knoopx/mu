import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { CHANGE_STACK_ITEMS, OPLOG_ITEMS } from "./fixtures/change-stack";

describe("the logs vcs stages", () => {
  checkStagedLogs([
    { name: "change stack", items: CHANGE_STACK_ITEMS },
    { name: "op log", items: OPLOG_ITEMS },
  ]);
});
