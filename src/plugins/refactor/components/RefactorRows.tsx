import { toolReaderOf } from "../../core/components/ToolReaderRows";
import {
  DROP_IMPORTS_TOOL,
  EXTRACT_COMMAND,
  FIX_IMPORTS_TOOL,
  REFACTOR_COMMAND_NAMES,
  RENAME_COMMAND,
} from "../constants";
import {
  refactorChipsOf,
  refactorRowsOf,
  refactorSectionsOf,
  refactorToolViewOf,
  type RefactorToolView,
} from "../lib/toolView";

export const isRefactorCommand = (name: string): boolean =>
  REFACTOR_COMMAND_NAMES.includes(name.toLowerCase());

const RUNNING: Readonly<Record<string, string>> = {
  [RENAME_COMMAND]: "reading the project for the name",
  [EXTRACT_COMMAND]: "reading the definition and the imports that reach it",
  [DROP_IMPORTS_TOOL]: "reading what each file brings in",
  [FIX_IMPORTS_TOOL]: "reading where each import path leads",
};

const EMPTY: Readonly<Record<string, string>> = {
  [RENAME_COMMAND]: "every spelling was held back",
  [EXTRACT_COMMAND]: "nothing to move",
  [DROP_IMPORTS_TOOL]: "every import is used",
  [FIX_IMPORTS_TOOL]: "every path leads somewhere",
};

export const REFACTOR_ROWS = toolReaderOf<RefactorToolView>({
  viewOf: (item) =>
    refactorToolViewOf(item.name, item.args ?? {}, item.details),

  running: RUNNING,
  runningDefault: "reading the project",

  empty: EMPTY,
  emptyDefault: "nothing changed",
  clean: ["nothing"],

  stated: {
    preview: "a look-ahead: nothing was written",
  },

  scopeOf: (_tool, view) => view.scope,

  rowsOf: refactorRowsOf,
  sectionsOf: refactorSectionsOf,
  chipsOf: refactorChipsOf,

  errorOf: (view) => (view.status === "refused" ? view.error : ""),
  failure: "the rewrite was refused",
});
