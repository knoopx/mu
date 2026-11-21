import { definePlugin } from "../core/lib/plugin/manifest";
import { REFACTOR_IDENTITY } from "./identity";
import { REFACTOR_ROWS, isRefactorCommand } from "./components/RefactorRows";
import { refactorDropImportsCommand } from "./tools/refactorDropImports";
import { refactorExtractCommand } from "./tools/refactorExtract";
import { refactorFixImportsCommand } from "./tools/refactorFixImports";
import { refactorRenameCommand } from "./tools/refactorRename";

export const refactorPlugin = definePlugin(
  "refactor",
  REFACTOR_IDENTITY,
  (app) => {
    app.commands.register(
      refactorRenameCommand,
      refactorExtractCommand,
      refactorDropImportsCommand,
      refactorFixImportsCommand,
    );

    app.log.rows({
      key: "refactor",
      owns: isRefactorCommand,
      ...REFACTOR_ROWS,
    });
  },
);
