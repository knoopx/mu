import { describe } from "vitest";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { TYPESCRIPT_ITEMS } from "./fixtures/checked-write";

describe("the logs typescript stages", () => {
  checkStagedLogs([{ name: "checked write", items: TYPESCRIPT_ITEMS }]);
});
