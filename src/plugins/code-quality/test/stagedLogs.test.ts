import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { FILE_TIDY_ITEMS } from "./fixtures/file-tidy";

describe("the logs code-quality stages", () => {
  checkStagedLogs([{ name: "file tidy", items: FILE_TIDY_ITEMS }]);
});
