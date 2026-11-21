import { definePlugin } from "../core/lib/plugin/manifest";
import { REFACTOR_ROWS, isRefactorTool } from "./components/RefactorRows";
import { PLUGIN_MARK, REFACTOR_LABEL, REFACTOR_SUMMARY } from "./constants";
import { refactorDropImportsTool } from "./tools/refactorDropImports";
import { refactorExtractTool } from "./tools/refactorExtract";
import { refactorFixImportsTool } from "./tools/refactorFixImports";
import { refactorRenameTool } from "./tools/refactorRename";

export const refactorPlugin = definePlugin(
  "refactor",
  {
    title: REFACTOR_LABEL,
    summary: REFACTOR_SUMMARY,
    icon: PLUGIN_MARK,
    category: "project",
  },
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
