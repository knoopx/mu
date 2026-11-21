import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { TYPESCRIPT_ITEMS } from "./fixtures/checked-write";

describe("the logs typescript stages", () => {
  checkStagedLogs([{ name: "checked write", items: TYPESCRIPT_ITEMS }]);
});
