import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { SNAPCOMPACT_ITEMS } from "./fixtures/snapcompact";

describe("the logs snapcompact stages", () => {
  checkStagedLogs([{ name: "snapcompact", items: SNAPCOMPACT_ITEMS }]);
});
