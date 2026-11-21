import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { PROJECT_SWITCH_ITEMS } from "./fixtures/project-switch";

describe("the logs projects stages", () => {
  checkStagedLogs([{ name: "project switch", items: PROJECT_SWITCH_ITEMS }]);
});
