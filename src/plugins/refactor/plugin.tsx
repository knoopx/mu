import { definePlugin } from "../core/lib/plugin/manifest";
import { REFACTOR_IDENTITY } from "./identity";
import { REFACTOR_ROWS, isRefactorTool } from "./components/RefactorRows";
import { refactorDropImportsTool } from "./tools/refactorDropImports";
import { refactorExtractTool } from "./tools/refactorExtract";
import { refactorFixImportsTool } from "./tools/refactorFixImports";
import { refactorRenameTool } from "./tools/refactorRename";

export const refactorPlugin = definePlugin(
  "refactor",
  REFACTOR_IDENTITY,
  (app) => {
    app.tools.register(
      refactorRenameTool,
      refactorExtractTool,
      refactorDropImportsTool,
      refactorFixImportsTool,
    );

    app.log.rows({
      key: "refactor",
      owns: isRefactorTool,
      ...REFACTOR_ROWS,
    });
  },
);
