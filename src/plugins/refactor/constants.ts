import type { IconName } from "adwaita-gpuix";
import type { SourceLanguage } from "../core/lib/languages/languages";

export const REFACTOR_LABEL = "Refactoring";
export const REFACTOR_SUMMARY =
  "Renames, extracts and repairs imports across the whole project";

export const RENAME_COMMAND = "refactor-rename";
export const EXTRACT_COMMAND = "refactor-extract";
export const DROP_IMPORTS_TOOL = "refactor-drop-imports";
export const FIX_IMPORTS_TOOL = "refactor-fix-imports";

export const REFACTOR_COMMAND_NAMES: readonly string[] = [
  RENAME_COMMAND,
  EXTRACT_COMMAND,
  DROP_IMPORTS_TOOL,
  FIX_IMPORTS_TOOL,
];

export const PLUGIN_MARK: IconName = "transform";
export const RENAME_MARK: IconName = "drive-file-rename";
export const EXTRACT_MARK: IconName = "drive-file-move";
export const DROP_IMPORTS_MARK: IconName = "delete-sweep";
export const FIX_IMPORTS_MARK: IconName = "link";

// The tools rewrite source they can read, and say so about the rest. The four
// share one family: the grammar shapes the import and declaration tables hold.
export const EDIT_LANGUAGES: readonly SourceLanguage[] = [
  "typescript",
  "tsx",
  "javascript",
];

export const MAX_PROJECT_FILES = 4_000;

export const MAX_REWRITE_FILES = 600;

export const PARSE_BUDGET_MS = 400;

export const DEFAULT_ROW_LIMIT = 30;

// A sweep reads whole files, so it stops somewhere by itself.
export const DEFAULT_SWEEP_FILES = 400;

export const MAX_NAME_CHARS = 120;
export const MAX_PATH_CHARS = 300;

export const MAX_HELD_ROWS = 12;
export const MAX_SKIPPED_ROWS = 8;
export const MAX_SUGGESTED = 4;
